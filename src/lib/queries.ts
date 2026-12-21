import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type MonthlyMetric = { month: string; opportunities?: number; commissions: number; partners?: number };
export type PartnerDashboard = { prospects: number; contacts: number; open_opportunities: number; demos: number; converted_clients: number; active_subscriptions: number; conversion_percent: number; pending_cents: number; approved_cents: number; paid_cents: number; trainings_pending: number; monthly: MonthlyMetric[] };
export type FinancialSummary = { pending_cents: number; approved_cents: number; available_cents: number; paid_cents: number; minimum_withdrawal_cents: number };
export type TeamDashboard = { sellers: number; active_sellers: number; opportunities: number; conversions: number; eligible_subscriptions: number; team_commissions_cents: number };
export type AdminDashboard = { partners: number; pending_approvals: number; active_partners: number; opportunities: number; active_subscriptions: number; commissions_cents: number; pending_withdrawals: number; webhook_failures: number; monthly: MonthlyMetric[] };

function unwrap<T>(data: unknown, error: { message: string } | null): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export const partnerDashboardOptions = () => queryOptions({ queryKey: ["partner-dashboard"], queryFn: async () => { const { data, error } = await supabase.rpc("get_partner_dashboard"); return unwrap<PartnerDashboard>(data, error); } });
export const financialSummaryOptions = () => queryOptions({ queryKey: ["financial-summary"], queryFn: async () => { const { data, error } = await supabase.rpc("get_financial_summary"); return unwrap<FinancialSummary>(data, error); } });
export const teamDashboardOptions = () => queryOptions({ queryKey: ["team-dashboard"], queryFn: async () => { const { data, error } = await supabase.rpc("get_team_dashboard"); return unwrap<TeamDashboard>(data, error); } });
export const adminDashboardOptions = () => queryOptions({ queryKey: ["admin-dashboard"], queryFn: async () => { const { data, error } = await supabase.rpc("get_admin_dashboard"); return unwrap<AdminDashboard>(data, error); } });
