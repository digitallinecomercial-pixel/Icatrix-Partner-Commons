import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Clientes ativos necessários para liberar a montagem de equipe. */
export const TEAM_UNLOCK_CLIENTS = 10;

export type LeadershipTier = { min_active_sellers: number; percentage: number };

/** Faixas de liderança: 2% (1–9 vendedores ativos), 3% (10–24) e 5% (25+). */
export const DEFAULT_LEADERSHIP_TIERS: LeadershipTier[] = [
  { min_active_sellers: 1, percentage: 0.02 },
  { min_active_sellers: 10, percentage: 0.03 },
  { min_active_sellers: 25, percentage: 0.05 },
];

const sorted = (tiers: LeadershipTier[]) => [...tiers].sort((a, b) => a.min_active_sellers - b.min_active_sellers);

export function canBuildTeam(activeClients: number, required = TEAM_UNLOCK_CLIENTS) {
  return activeClients >= required;
}

/** Percentual do líder para a quantidade de vendedores ativos; 0 quando ninguém vendeu. */
export function leadershipPercentage(activeSellers: number, tiers: LeadershipTier[] = DEFAULT_LEADERSHIP_TIERS) {
  let percentage = 0;
  for (const tier of sorted(tiers)) if (activeSellers >= tier.min_active_sellers) percentage = tier.percentage;
  return percentage;
}

export function nextLeadershipTier(activeSellers: number, tiers: LeadershipTier[] = DEFAULT_LEADERSHIP_TIERS) {
  return sorted(tiers).find((tier) => tier.min_active_sellers > activeSellers) ?? null;
}

export const formatPercent = (value: number) => `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value * 100)}%`;

export function tierRangeLabel(tier: LeadershipTier, tiers: LeadershipTier[]) {
  const next = sorted(tiers).find((item) => item.min_active_sellers > tier.min_active_sellers);
  return next ? `${tier.min_active_sellers} a ${next.min_active_sellers - 1} vendedores ativos` : `${tier.min_active_sellers} ou mais vendedores ativos`;
}

export function whatsappLink(phone: string | null | undefined, message: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export type TeamMemberStatus = {
  id: string; full_name: string; whatsapp: string | null; city: string | null; status: string; joined_at: string;
  active_clients: number; new_sales: number; can_build_team: boolean; generated_cents: number;
};
export type LeadershipStatus = {
  active_clients: number; required_clients: number; window_days: number; can_build_team: boolean;
  team: { id: string; name: string; invite_code: string; active: boolean } | null;
  member_of: { team_name: string; leader_name: string | null } | null;
  active_sellers: number; current_percentage: number; tiers: LeadershipTier[];
  totals: { pending_cents: number; approved_cents: number; paid_cents: number };
  members: TeamMemberStatus[];
};
export type AdminTeamsOverview = {
  required_clients: number; window_days: number;
  teams: {
    id: string; name: string; active: boolean; invite_code: string;
    leader: { id: string; full_name: string; email: string; status: string } | null;
    active_sellers: number; current_percentage: number; leadership_cents: number;
    members: { id: string; full_name: string; email: string; status: string; active_clients: number; new_sales: number; can_build_team: boolean }[];
  }[];
  ready_partners: { id: string; full_name: string; email: string; active_clients: number }[];
};

export const leadershipStatusOptions = () => queryOptions({
  queryKey: ["leadership-status"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("get_leadership_status");
    if (error) throw new Error(error.message);
    return data as unknown as LeadershipStatus;
  },
});

export const adminTeamsOverviewOptions = () => queryOptions({
  queryKey: ["admin-teams-overview"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("get_admin_teams_overview");
    if (error) throw new Error(error.message);
    return data as unknown as AdminTeamsOverview;
  },
});
