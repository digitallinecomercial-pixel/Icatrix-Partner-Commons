import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { withPendingMigrationRpc } from "@/lib/pending-migration-rpc";

function decodeHex(value: string) {
  if (!/^[0-9a-f]{64}$/i.test(value)) return null;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}
function constantTimeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
async function verifyBridgeSignature(raw: string, timestamp: string, signature: string, secret: string) {
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
  const supplied = decodeHex(signature);
  if (!supplied) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${raw}`)));
  return constantTimeEqual(expected, supplied);
}

export const Route = createFileRoute("/api/public/icatrix-billing-bridge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["ICATRIX_BRIDGE_SECRET"];
        if (!secret) return Response.json({ error: "Bridge not configured" }, { status: 503 });
        const timestamp = request.headers.get("x-icatrix-timestamp") ?? "";
        const signature = request.headers.get("x-icatrix-signature") ?? "";
        const raw = await request.text();
        if (raw.length > 256_000) return Response.json({ error: "Payload too large" }, { status: 413 });
        if (!(await verifyBridgeSignature(raw, timestamp, signature, secret)))
          return Response.json({ error: "Invalid bridge signature" }, { status: 401 });
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        const parsed = z.object({
          eventId: z.string().min(3).max(255),
          eventType: z.enum(["invoice.paid", "invoice.payment_refunded", "charge.refunded", "charge.dispute.created", "charge.dispute.closed"]),
          payload: z.record(z.string(), z.unknown()),
        }).strict().safeParse(body);
        if (!parsed.success) return Response.json({ error: "Invalid event" }, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await withPendingMigrationRpc(supabaseAdmin).rpc("process_icatrix_billing_event", {
          p_event_id: parsed.data.eventId,
          p_event_type: parsed.data.eventType,
          p_payload: parsed.data.payload as Json,
        });
        if (error) {
          console.error("icatrix_bridge_inbox", error.message);
          return Response.json({ error: "Could not persist event" }, { status: 500 });
        }
        const status = typeof data === "object" && data !== null && "status" in data ? data["status"] : "failed";
        return Response.json({ received: status !== "failed", status }, { status: status === "failed" ? 500 : 202 });
      },
    },
  },
});
