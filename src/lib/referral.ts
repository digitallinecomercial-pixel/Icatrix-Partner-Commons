import { z } from "zod";

export const referralCodeSchema = z.string().trim().toUpperCase().regex(/^ICX-[A-Z0-9]{8}$/, "Link de indicação inválido");
export const referredLeadSchema = z.object({
  code: referralCodeSchema,
  business: z.string().trim().min(2, "Informe o estabelecimento").max(160),
  contact: z.string().trim().min(2, "Informe seu nome").max(160),
  email: z.string().trim().email("Informe um e-mail válido").max(255),
  phone: z.string().trim().min(8, "Informe um telefone válido").max(40),
  consent: z.boolean().refine(Boolean, "Autorize o contato para continuar"),
});
export type ReferralAttribution = { code: string; id: string; expiresAt: number };
export const ATTRIBUTION_DAYS = 60;
const attributionSchema = z.object({ code: referralCodeSchema, id: z.string().uuid(), expiresAt: z.number().positive() });
export function readAttribution(value: string | undefined, now: number): ReferralAttribution | null {
  if (!value) return null;
  try {
    const parsed = attributionSchema.safeParse(JSON.parse(value));
    return parsed.success && parsed.data.expiresAt > now ? parsed.data : null;
  } catch { return null; }
}
export function buildReferralLink(code: string, campaign = "") {
  // The partner's commercial link must send prospects to the main ICATRIX
  // signup flow. The main app reads ?ref= on /registar, stores the code with
  // the pending business draft, and carries it into Stripe subscription metadata.
  const url = new URL("/registar", "https://icatrix.com");
  url.searchParams.set("ref", referralCodeSchema.parse(code));
  if (campaign.trim()) url.searchParams.set("utm_campaign", campaign.trim().slice(0, 60));
  return url.toString();
}
