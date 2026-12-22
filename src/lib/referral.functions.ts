import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie, setResponseHeader, getRequestUrl } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { ATTRIBUTION_DAYS, readAttribution, referralCodeSchema, referredLeadSchema } from "@/lib/referral";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Serviço de indicações indisponível");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}
const cookieName = "icatrix_partner_attribution";

export const getReferralPartner = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ code: referralCodeSchema }).parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const result = await publicClient().rpc("get_referral_partner", { p_code: data.code });
    if (result.error) throw new Error("Não foi possível consultar a indicação");
    return result.data?.[0] ?? null;
  });

export const beginReferral = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: referralCodeSchema, campaign: z.string().trim().max(60).default("") }).parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const client = publicClient();
    const now = Date.now();
    const previous = readAttribution(getCookie(cookieName), now);
    if (previous) {
      const partner = await client.rpc("get_referral_partner", { p_code: previous.code });
      if (partner.error) throw new Error("Não foi possível verificar sua indicação");
      if (partner.data?.length) return { ok: true };
    }
    const result = await client.rpc("register_referral_click", { p_code: data.code, p_campaign: data.campaign, p_visitor_token: crypto.randomUUID() });
    if (result.error || !result.data) throw new Error("Link de indicação inválido ou inativo");
    const secure = getRequestUrl().protocol === "https:";
    setCookie(cookieName, JSON.stringify({ code: data.code, id: result.data, expiresAt: now + ATTRIBUTION_DAYS * 86400000 }), {
      httpOnly: true, secure, sameSite: secure ? "none" : "lax", path: "/", maxAge: ATTRIBUTION_DAYS * 86400,
    });
    return { ok: true };
  });

export const submitReferredLead = createServerFn({ method: "POST" })
  .inputValidator((input) => referredLeadSchema.parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const attribution = readAttribution(getCookie(cookieName), Date.now());
    if (!attribution) throw new Error("Reabra o link de indicação antes de enviar seus dados");
    const result = await publicClient().rpc("register_referred_lead", {
      p_code: attribution.code, p_referral_id: attribution.id,
      p_business: data.business, p_contact: data.contact, p_email: data.email, p_phone: data.phone,
    });
    if (result.error) throw new Error("Não foi possível enviar. Confira os dados e reabra o link de indicação.");
    // Never return client IDs or reveal whether this e-mail already exists.
    return { ok: true };
  });
