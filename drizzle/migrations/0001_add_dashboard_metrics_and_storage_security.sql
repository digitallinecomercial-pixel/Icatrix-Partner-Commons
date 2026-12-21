CREATE INDEX campaigns_created_by_idx ON public.campaigns (created_by);
CREATE INDEX commission_rules_created_by_idx ON public.commission_rules (created_by);
CREATE INDEX commission_history_commission_idx ON public.commission_status_history (commission_id, created_at DESC);
CREATE INDEX commissions_original_idx ON public.commissions (original_commission_id);
CREATE INDEX commissions_client_idx ON public.commissions (referred_client_id);
CREATE INDEX commissions_rule_idx ON public.commissions (rule_id);
CREATE INDEX referrals_referral_client_idx ON public.referred_clients (referral_id);
CREATE INDEX referred_clients_opportunity_idx ON public.referred_clients (opportunity_id);
CREATE INDEX subscriptions_plan_idx ON public.subscriptions (plan_code);
CREATE INDEX withdrawals_reviewed_by_idx ON public.withdrawals (reviewed_by);
CREATE INDEX ledger_commission_idx ON public.financial_ledger (commission_id);
CREATE INDEX ledger_withdrawal_idx ON public.financial_ledger (withdrawal_id);
CREATE INDEX progress_training_idx ON public.training_progress (training_id);
CREATE INDEX downloads_material_idx ON public.material_downloads (material_id);
CREATE INDEX downloads_user_idx ON public.material_downloads (user_id, downloaded_at DESC);
CREATE INDEX privacy_requests_user_idx ON public.privacy_requests (user_id, created_at DESC);

CREATE POLICY materials_storage_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'partner-materials');
CREATE POLICY materials_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'partner-materials' AND public.is_admin());
CREATE POLICY materials_storage_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'partner-materials' AND public.is_admin()) WITH CHECK (bucket_id = 'partner-materials' AND public.is_admin());
CREATE POLICY materials_storage_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'partner-materials' AND public.is_admin());
CREATE POLICY receipts_storage_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'payment-receipts' AND (public.is_admin() OR (storage.foldername(name))[1] = (select auth.uid())::text));
CREATE POLICY receipts_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'payment-receipts' AND public.is_admin());
CREATE POLICY receipts_storage_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'payment-receipts' AND public.is_admin()) WITH CHECK (bucket_id = 'payment-receipts' AND public.is_admin());
CREATE POLICY receipts_storage_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'payment-receipts' AND public.is_admin());

CREATE OR REPLACE FUNCTION public.manage_user_role(p_user_id uuid, p_role public.app_role, p_operation text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  IF p_operation = 'add' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, p_role) ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF p_operation = 'remove' THEN
    IF p_user_id = (select auth.uid()) AND p_role = 'superadmin' THEN RAISE EXCEPTION 'Você não pode remover o próprio papel de superadmin'; END IF;
    DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = p_role;
  ELSE RAISE EXCEPTION 'Operação inválida'; END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ((select auth.uid()), 'role_' || p_operation, 'user_roles', p_user_id::text, jsonb_build_object('role', p_role));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.manage_user_role(uuid, public.app_role, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.manage_user_role(uuid, public.app_role, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_partner_dashboard()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE v_user uuid := (select auth.uid()); v_total bigint; v_converted bigint;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE status = 'conversao') INTO v_total, v_converted FROM public.opportunities WHERE partner_id = v_user;
  RETURN jsonb_build_object(
    'prospects', v_total,
    'contacts', (SELECT count(*) FROM public.activities WHERE partner_id = v_user),
    'open_opportunities', (SELECT count(*) FROM public.opportunities WHERE partner_id = v_user AND status NOT IN ('conversao', 'nao_convertido', 'perdido')),
    'demos', (SELECT count(*) FROM public.opportunities WHERE partner_id = v_user AND status = 'demonstracao_agendada'),
    'converted_clients', v_converted,
    'active_subscriptions', (SELECT count(*) FROM public.subscriptions s JOIN public.referred_clients rc ON rc.id = s.referred_client_id WHERE rc.partner_id = v_user AND s.status IN ('active', 'trialing')),
    'conversion_percent', CASE WHEN v_total > 0 THEN round(v_converted::numeric * 100 / v_total, 1) ELSE 0 END,
    'pending_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = v_user AND status IN ('pending', 'eligible')),
    'approved_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = v_user AND status = 'approved'),
    'paid_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = v_user AND status = 'paid'),
    'trainings_pending', (SELECT count(*) FROM public.trainings t WHERE t.published AND NOT EXISTS (SELECT 1 FROM public.training_progress tp WHERE tp.training_id = t.id AND tp.user_id = v_user AND tp.completed_at IS NOT NULL)),
    'monthly', (SELECT coalesce(jsonb_agg(jsonb_build_object('month', month, 'opportunities', opportunities, 'commissions', commissions) ORDER BY month), '[]') FROM (
      SELECT m.month, coalesce(o.opportunities, 0) AS opportunities, coalesce(c.commissions, 0) AS commissions
      FROM (SELECT generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS month) m
      LEFT JOIN (SELECT date_trunc('month', created_at) AS month, count(*) AS opportunities FROM public.opportunities WHERE partner_id = v_user GROUP BY 1) o ON o.month = m.month
      LEFT JOIN (SELECT date_trunc('month', created_at) AS month, sum(amount_cents) AS commissions FROM public.commissions WHERE partner_id = v_user GROUP BY 1) c ON c.month = m.month
    ) monthly_data)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_partner_dashboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_partner_dashboard() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_financial_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'pending_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = (select auth.uid()) AND status IN ('pending', 'eligible')),
    'approved_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = (select auth.uid()) AND status = 'approved'),
    'available_cents', (SELECT coalesce(sum(c.amount_cents), 0) FROM public.commissions c LEFT JOIN public.withdrawal_items wi ON wi.commission_id = c.id WHERE c.partner_id = (select auth.uid()) AND c.status = 'approved' AND c.amount_cents > 0 AND wi.commission_id IS NULL),
    'paid_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE partner_id = (select auth.uid()) AND status = 'paid'),
    'minimum_withdrawal_cents', (SELECT coalesce((value->>'minimum_withdrawal_cents')::bigint, 10000) FROM public.program_settings WHERE key = 'finance')
  );
$$;
REVOKE EXECUTE ON FUNCTION public.get_financial_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_financial_summary() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_team_dashboard()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  RETURN jsonb_build_object(
    'sellers', (SELECT count(*) FROM public.team_members WHERE active AND team_id IN (SELECT public.user_team_ids())),
    'active_sellers', (SELECT count(DISTINCT tm.user_id) FROM public.team_members tm WHERE tm.active AND tm.team_id IN (SELECT public.user_team_ids()) AND EXISTS (SELECT 1 FROM public.opportunities o WHERE o.partner_id = tm.user_id AND o.created_at >= now() - interval '30 days')),
    'opportunities', (SELECT count(*) FROM public.opportunities o JOIN public.team_members tm ON tm.user_id = o.partner_id WHERE tm.active AND tm.team_id IN (SELECT public.user_team_ids())),
    'conversions', (SELECT count(*) FROM public.opportunities o JOIN public.team_members tm ON tm.user_id = o.partner_id WHERE tm.active AND tm.team_id IN (SELECT public.user_team_ids()) AND o.status = 'conversao'),
    'eligible_subscriptions', (SELECT count(*) FROM public.subscriptions s JOIN public.referred_clients rc ON rc.id = s.referred_client_id JOIN public.team_members tm ON tm.user_id = rc.partner_id WHERE tm.active AND tm.team_id IN (SELECT public.user_team_ids()) AND s.status = 'active'),
    'team_commissions_cents', (SELECT coalesce(sum(c.amount_cents), 0) FROM public.commissions c JOIN public.team_members tm ON tm.user_id = c.partner_id WHERE tm.active AND tm.team_id IN (SELECT public.user_team_ids()) AND c.status IN ('approved', 'paid'))
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_team_dashboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_team_dashboard() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_admin_dashboard()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  RETURN jsonb_build_object(
    'partners', (SELECT count(*) FROM public.profiles),
    'pending_approvals', (SELECT count(*) FROM public.profiles WHERE status = 'pending'),
    'active_partners', (SELECT count(*) FROM public.profiles WHERE status = 'approved'),
    'opportunities', (SELECT count(*) FROM public.opportunities),
    'active_subscriptions', (SELECT count(*) FROM public.subscriptions WHERE status IN ('active', 'trialing')),
    'commissions_cents', (SELECT coalesce(sum(amount_cents), 0) FROM public.commissions WHERE status <> 'reversed'),
    'pending_withdrawals', (SELECT count(*) FROM public.withdrawals WHERE status = 'pending'),
    'webhook_failures', (SELECT count(*) FROM public.webhook_events WHERE status IN ('failed', 'needs_review')),
    'monthly', (SELECT coalesce(jsonb_agg(jsonb_build_object('month', month, 'partners', partners, 'commissions', commissions) ORDER BY month), '[]') FROM (
      SELECT m.month, coalesce(p.partners, 0) AS partners, coalesce(c.commissions, 0) AS commissions
      FROM (SELECT generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS month) m
      LEFT JOIN (SELECT date_trunc('month', created_at) AS month, count(*) AS partners FROM public.profiles GROUP BY 1) p ON p.month = m.month
      LEFT JOIN (SELECT date_trunc('month', created_at) AS month, sum(amount_cents) AS commissions FROM public.commissions GROUP BY 1) c ON c.month = m.month
    ) monthly_data)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_dashboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard() TO authenticated, service_role;
