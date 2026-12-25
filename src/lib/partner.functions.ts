import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { withdrawalSchema } from "@/lib/schemas";
import { getErrorMessage } from "@/lib/format";

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => withdrawalSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("request_withdrawal", { p_amount_cents: data.amountCents, p_key_type: data.keyType, p_key: data.key });
    if (error) throw new Error(getErrorMessage(error));
    return { id };
  });

export const setCommissionStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), status: z.enum(["pending", "eligible", "approved", "blocked"]), reason: z.string().trim().min(3).max(500) }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_commission_status", { p_id: data.id, p_status: data.status, p_reason: data.reason });
    if (error) throw new Error(getErrorMessage(error));
    return { ok: true };
  });

export const reviewWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), status: z.enum(["approved", "rejected", "paid"]), reason: z.string().max(500).default(""), receiptUrl: z.string().max(1000).default("") }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("review_withdrawal", { p_id: data.id, p_status: data.status, p_reason: data.reason, p_receipt_url: data.receiptUrl });
    if (error) throw new Error(getErrorMessage(error));
    return { ok: true };
  });

export const submitTraining = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ trainingId: z.string().uuid(), answers: z.array(z.number().int().min(0).max(20)).max(30) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("submit_training", { p_training_id: data.trainingId, p_answers: data.answers });
    if (error) throw new Error(getErrorMessage(error));
    return result;
  });

export const manageUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid(), role: z.enum(["superadmin", "administrador", "gerente_comercial", "lider_comercial", "parceiro_comercial", "cliente_indicado"]), operation: z.enum(["add", "remove"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("manage_user_role", { p_user_id: data.userId, p_role: data.role, p_operation: data.operation });
    if (error) throw new Error(getErrorMessage(error));
    return { ok: true };
  });

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error } = await context.supabase.rpc("is_admin");
    if (error || !allowed) throw new Error("Acesso restrito");
    return { webhookConfigured: Boolean(process.env["STRIPE_WEBHOOK_SECRET"]), endpointPath: "/api/public/stripe-webhook", signatureToleranceSeconds: 300 };
  });

export const exportOwnData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;
    const [profile, opportunities, activities, commissions, consents, requests] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("id", userId).single(),
      context.supabase.from("opportunities").select("*").eq("partner_id", userId),
      context.supabase.from("activities").select("*").eq("partner_id", userId),
      context.supabase.from("commissions").select("*").eq("partner_id", userId),
      context.supabase.from("consents").select("*").eq("user_id", userId),
      context.supabase.from("privacy_requests").select("*").eq("user_id", userId),
    ]);
    const failure = [profile, opportunities, activities, commissions, consents, requests].find((result) => result.error);
    if (failure?.error) throw new Error(getErrorMessage(failure.error));
    return { exportedAt: new Date().toISOString(), profile: profile.data, opportunities: opportunities.data, activities: activities.data, commissions: commissions.data, consents: consents.data, privacyRequests: requests.data };
  });

export const createMyTeam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ name: z.string().trim().min(2).max(120) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("create_my_team", { p_name: data.name });
    if (error) throw new Error(getErrorMessage(error));
    return { id };
  });

export const removeTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("remove_my_team_member", { p_user_id: data.userId });
    if (error) throw new Error(getErrorMessage(error));
    return { ok: true };
  });
