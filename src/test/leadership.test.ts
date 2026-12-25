import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canBuildTeam, leadershipPercentage, nextLeadershipTier, TEAM_UNLOCK_CLIENTS } from "@/lib/leadership";

const migration = readFileSync("drizzle/migrations/0016_leadership_teams_and_tiers.sql", "utf8");

describe("liberação da equipe", () => {
  it("exige 10 clientes ativos para montar equipe", () => {
    expect(TEAM_UNLOCK_CLIENTS).toBe(10);
    expect(canBuildTeam(9)).toBe(false);
    expect(canBuildTeam(10)).toBe(true);
    expect(migration).toMatch(/leadership_setting\('min_active_clients', 10\)/);
    expect(migration).toMatch(/IF v_clients < v_required THEN\s+RAISE EXCEPTION/);
  });
});

describe("faixas de liderança", () => {
  it("não paga liderança sem vendedor ativo", () => {
    expect(leadershipPercentage(0)).toBe(0);
  });
  it("paga 2% de 1 a 9 vendedores ativos", () => {
    expect(leadershipPercentage(1)).toBe(0.02);
    expect(leadershipPercentage(9)).toBe(0.02);
  });
  it("paga 3% de 10 a 24 vendedores ativos", () => {
    expect(leadershipPercentage(10)).toBe(0.03);
    expect(leadershipPercentage(24)).toBe(0.03);
  });
  it("paga 5% com 25 ou mais vendedores ativos", () => {
    expect(leadershipPercentage(25)).toBe(0.05);
    expect(leadershipPercentage(80)).toBe(0.05);
  });
  it("aponta a próxima faixa", () => {
    expect(nextLeadershipTier(4)?.min_active_sellers).toBe(10);
    expect(nextLeadershipTier(12)?.min_active_sellers).toBe(25);
    expect(nextLeadershipTier(30)).toBeNull();
  });
});

describe("liderança em 1 único nível", () => {
  it("só gera comissão de liderança a partir de vendas diretas", () => {
    expect(migration).toMatch(/IF NEW\.kind <> 'direct' THEN RETURN NEW; END IF;/);
    expect(migration).toMatch(/t\.leader_id <> NEW\.partner_id/);
  });
  it("não altera a regra de 30% do vendedor", () => {
    expect(migration).not.toMatch(/category\s*=\s*'parceiro_comercial'/);
    expect(migration).not.toMatch(/process_icatrix_billing_event/);
  });
});

import { ledgerEntryLabel } from "@/lib/format";

describe("nomes das movimentações do financeiro", () => {
  it("mostra comissão e estorno em português", () => {
    expect(ledgerEntryLabel("commission_earned")).toBe("Comissão recebida");
    expect(ledgerEntryLabel("commission_reversal")).toBe("Estorno de comissão");
  });
  it("nunca mostra o código técnico de um tipo desconhecido", () => {
    expect(ledgerEntryLabel("some_new_type")).toBe("Movimentação");
  });
});
