import { describe, expect, it } from "vitest";
import { ATTRIBUTION_DAYS, buildReferralLink, readAttribution, referredLeadSchema } from "@/lib/referral";

describe("Indicação comercial", () => {
  const now = 1700000000000;
  const original = { code: "ICX-1234ABCD", id: "00000000-0000-4000-8000-000000000001", expiresAt: now + 60 * 86400000 };
  it("preserva a primeira indicação válida durante 60 dias", () => {
    expect(ATTRIBUTION_DAYS).toBe(60);
    expect(readAttribution(JSON.stringify(original), now + 59 * 86400000)).toEqual(original);
  });
  it("não reutiliza uma indicação após o fim da janela", () => {
    expect(readAttribution(JSON.stringify(original), original.expiresAt)).toBeNull();
  });
  it("não aceita cookies inválidos", () => {
    expect(readAttribution("invalid", now)).toBeNull();
    expect(readAttribution(JSON.stringify({ ...original, id: "not-an-id" }), now)).toBeNull();
  });
  it("exige autorização para o contato comercial", () => {
    const input = { code: original.code, business: "Estabelecimento teste", contact: "Contato teste", email: "teste@example.com", phone: "11999999999", consent: false };
    expect(referredLeadSchema.safeParse(input).success).toBe(false);
    expect(referredLeadSchema.safeParse({ ...input, consent: true }).success).toBe(true);
  });
  it("gera link de produção sem depender do endereço da prévia", () => {
    const link = new URL(buildReferralLink(original.code, "visitas & ações"));
    expect(link.origin).toBe("https://icatrix.com");
    expect(link.pathname).toBe("/registar");
    expect(link.searchParams.get("ref")).toBe("ICX-1234ABCD");
    expect(link.searchParams.get("utm_campaign")).toBe("visitas & ações");
  });
});
