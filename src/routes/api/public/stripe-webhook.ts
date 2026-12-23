import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { withPendingMigrationRpc } from "@/lib/pending-migration-rpc";

function fromHex(hex: string) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}

async function validStripeSignature(rawBody: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((part) => {
    const separator = part.indexOf("=");
    return [part.slice(0, separator), part.slice(separator + 1)];
  }));
  const timestamp = Number(parts["t"]);
  const signature = parts["v1"];
  if (!Number.isFinite(timestamp) || !signature || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)));
  return equalBytes(expected, fromHex(signature));
}

export const Route = createFileRoute("/api/public/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["STRIPE_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ error: "Integração não configurada" }, { status: 503 });
        const rawBody = await request.text();
        const signature = request.headers.get("stripe-signature");
        if (!signature || !(await validStripeSignature(rawBody, signature, secret))) return Response.json({ error: "Assinatura inválida" }, { status: 400 });
        let payload: unknown;
        try { payload = JSON.parse(rawBody); } catch { return Response.json({ error: "JSON inválido" }, { status: 400 }); }
        const parsed = z.object({ id: z.string().min(3).max(255), type: z.string().min(3).max(120) }).passthrough().safeParse(payload);
        if (!parsed.success) return Response.json({ error: "Evento inválido" }, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await withPendingMigrationRpc(supabaseAdmin).rpc("record_partner_stripe_event", { p_event_id: parsed.data.id, p_event_type: parsed.data.type, p_payload: parsed.data as unknown as Json });
        if (error) return Response.json({ error: "Falha ao registrar evento" }, { status: 500 });
        const status = typeof data === "object" && data !== null && "status" in data ? data["status"] : "failed";
        return Response.json({ received: status !== "failed", status }, { status: status === "failed" ? 500 : 200 });
      },
    },
  },
});
