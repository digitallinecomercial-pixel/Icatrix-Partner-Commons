import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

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
async function verifySignature(raw: string, timestamp: string, signature: string, secret: string) {
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
  const supplied = decodeHex(signature);
  if (!supplied) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${raw}`)));
  return constantTimeEqual(expected, supplied);
}

export const Route = createFileRoute("/api/public/icatrix-signup-bridge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["ICATRIX_BRIDGE_SECRET"];
        if (!secret) return Response.json({ error: "Bridge not configured" }, { status: 503 });
        const timestamp = request.headers.get("x-icatrix-timestamp") ?? "";
        const signature = request.headers.get("x-icatrix-signature") ?? "";
        const raw = await request.text();
        if (raw.length > 32_000) return Response.json({ error: "Payload too large" }, { status: 413 });
        if (!(await verifySignature(raw, timestamp, signature, secret)))
          return Response.json({ error: "Invalid bridge signature" }, { status: 401 });
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        const parsed = z.object({
          eventId: z.string().min(3).max(255),
          payload: z.object({
            businessId: z.string().uuid(),
            referralCode: z.string().regex(/^ICX-[A-Z0-9]{8}$/),
            businessName: z.string().trim().min(2).max(160),
            contactName: z.string().trim().max(160),
            email: z.string().email().max(255).nullable(),
            segment: z.string().max(80),
          }).strict(),
        }).strict().safeParse(body);
        if (!parsed.success) return Response.json({ error: "Invalid signup event" }, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const processSignup = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
          name: "process_icatrix_signup_event",
          args: { p_event_id: string; p_payload: Json },
        ) => Promise<{ data: Json | null; error: { message: string } | null }>;
        const { data, error } = await processSignup("process_icatrix_signup_event", {
          p_event_id: parsed.data.eventId,
          p_payload: parsed.data.payload as unknown as Json,
        });
        if (error) {
          console.error("icatrix_signup_bridge", error.message);
          return Response.json({ error: "Could not persist signup event" }, { status: 500 });
        }
        const status = typeof data === "object" && data !== null && "status" in data ? data["status"] : "failed";
        return Response.json({ status }, { status: status === "failed" ? 500 : 202 });
      },
    },
  },
});
