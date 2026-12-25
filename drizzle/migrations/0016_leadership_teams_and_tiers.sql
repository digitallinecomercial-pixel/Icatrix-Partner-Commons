-- ===== Schema =====
ALTER TABLE public.commission_rules ADD COLUMN min_active_sellers integer;
COMMENT ON COLUMN public.commission_rules.min_active_sellers IS 'Faixas de liderança (category = lideranca): mínimo de vendedores ativos da equipe para aplicar o percentual.';

ALTER TABLE public.teams ADD COLUMN invite_code text NOT NULL DEFAULT ('EQ-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)));
CREATE UNIQUE INDEX teams_invite_code_key ON public.teams (invite_code);
CREATE UNIQUE INDEX teams_one_per_leader_key ON public.teams (leader_id) WHERE leader_id IS NOT NULL;

ALTER TABLE public.commissions
  ADD COLUMN kind text NOT NULL DEFAULT 'direct',
  ADD COLUMN source_commission_id uuid REFERENCES public.commissions(id) ON DELETE RESTRICT,
  ADD COLUMN team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;
ALTER TABLE public.commissions ADD CONSTRAINT commissions_kind_check
  CHECK (kind IN ('direct','leadership') AND (kind = 'direct' OR source_commission_id IS NOT NULL));
CREATE UNIQUE INDEX commissions_source_key ON public.commissions (source_commission_id) WHERE source_commission_id IS NOT NULL;
CREATE INDEX commissions_team_idx ON public.commissions (team_id);
CREATE INDEX commissions_leadership_partner_idx ON public.commissions (partner_id) WHERE kind = 'leadership';

-- ===== Internal helpers (not callable by app users) =====
CREATE OR REPLACE FUNCTION public.leadership_setting(p_key text, p_default integer)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT greatest(1, coalesce((SELECT nullif(value->>p_key, '')::integer FROM public.program_settings WHERE key = 'leadership'), p_default));
$fn$;

CREATE OR REPLACE FUNCTION public.leadership_active_clients(p_partner uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT count(DISTINCT rc.id)::integer
  FROM public.referred_clients rc
  JOIN public.subscriptions s ON s.referred_client_id = rc.id
  WHERE rc.partner_id = p_partner AND s.status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.commissions c
      WHERE c.subscription_id = s.id AND c.kind = 'direct' AND c.amount_cents > 0
        AND c.status NOT IN ('reversed', 'blocked')
    );
$fn$;

CREATE OR REPLACE FUNCTION public.leadership_new_sales(p_seller uuid, p_days integer)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT count(DISTINCT s.id)::integer
  FROM public.referred_clients rc
  JOIN public.subscriptions s ON s.referred_client_id = rc.id
  WHERE rc.partner_id = p_seller
    AND coalesce(s.started_at, s.created_at) >= now() - make_interval(days => p_days)
    AND EXISTS (
      SELECT 1 FROM public.commissions c
      WHERE c.subscription_id = s.id AND c.kind = 'direct' AND c.amount_cents > 0
        AND c.status NOT IN ('reversed', 'blocked')
    );
$fn$;

CREATE OR REPLACE FUNCTION public.leadership_team_active_sellers(p_team uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT count(*)::integer
  FROM public.team_members tm
  JOIN public.profiles p ON p.id = tm.user_id
  WHERE tm.team_id = p_team AND tm.active AND p.status = 'approved'
    AND public.leadership_new_sales(tm.user_id, public.leadership_setting('active_window_days', 30)) > 0;
$fn$;

CREATE OR REPLACE FUNCTION public.leadership_rate(p_active_sellers integer)
RETURNS TABLE(rule_id uuid, percentage numeric) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT cr.id, cr.percentage
  FROM public.commission_rules cr
  WHERE cr.active AND cr.category = 'lideranca' AND cr.min_active_sellers IS NOT NULL
    AND cr.min_active_sellers <= p_active_sellers
    AND cr.starts_at <= now() AND (cr.ends_at IS NULL OR cr.ends_at > now())
  ORDER BY cr.min_active_sellers DESC, cr.priority DESC, cr.created_at DESC
  LIMIT 1;
$fn$;

-- ===== Leadership commission: one level, on real paid direct sales =====
CREATE OR REPLACE FUNCTION public.apply_leadership_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_team uuid; v_leader uuid; v_active integer; v_rule uuid; v_rate numeric(7,5);
  v_amount bigint; v_id uuid; v_lc public.commissions%ROWTYPE;
  v_e0 bigint; v_r bigint; v_l0 bigint; v_lr bigint; v_target bigint; v_delta bigint;
  v_error text;
BEGIN
  IF NEW.kind <> 'direct' THEN RETURN NEW; END IF;
  BEGIN
    IF NEW.original_commission_id IS NULL AND NEW.amount_cents > 0 THEN
      SELECT t.id, t.leader_id INTO v_team, v_leader
      FROM public.team_members tm
      JOIN public.teams t ON t.id = tm.team_id
      JOIN public.profiles lp ON lp.id = t.leader_id
      WHERE tm.user_id = NEW.partner_id AND tm.active AND t.active
        AND t.leader_id <> NEW.partner_id AND lp.status = 'approved';
      IF v_team IS NULL THEN RETURN NEW; END IF;

      v_active := public.leadership_team_active_sellers(v_team);
      SELECT r.rule_id, r.percentage INTO v_rule, v_rate FROM public.leadership_rate(v_active) r;
      IF v_rule IS NULL OR v_rate IS NULL OR v_rate <= 0 OR v_rate > 0.10 THEN RETURN NEW; END IF;

      v_amount := round(NEW.eligible_amount_cents * v_rate);
      IF v_amount <= 0 THEN RETURN NEW; END IF;

      INSERT INTO public.commissions(
        partner_id, subscription_id, referred_client_id, external_event_id, rule_id,
        amount_cents, eligible_amount_cents, percentage, status, reason,
        kind, source_commission_id, team_id
      ) VALUES (
        v_leader, NEW.subscription_id, NEW.referred_client_id, 'leadership:' || NEW.external_event_id, v_rule,
        v_amount, NEW.eligible_amount_cents, v_rate, 'pending',
        'Liderança de equipe: ' || round(v_rate * 100, 2)::float8::text || '% sobre venda direta de vendedor do time (' || v_active || ' vendedor(es) ativo(s)); aguardando elegibilidade',
        'leadership', NEW.id, v_team
      )
      ON CONFLICT (external_event_id) DO NOTHING
      RETURNING id INTO v_id;

      IF v_id IS NOT NULL THEN
        INSERT INTO public.financial_ledger(partner_id, commission_id, entry_type, amount_cents, reason, external_event_id)
        VALUES (v_leader, v_id, 'commission_earned', v_amount,
          'Comissão de liderança calculada sobre venda direta da equipe', 'leadership:' || NEW.external_event_id);
      END IF;

    ELSIF NEW.original_commission_id IS NOT NULL AND NEW.amount_cents < 0 THEN
      SELECT * INTO v_lc FROM public.commissions
      WHERE source_commission_id = NEW.original_commission_id AND kind = 'leadership'
        AND original_commission_id IS NULL
      FOR UPDATE;
      IF NOT FOUND THEN RETURN NEW; END IF;

      SELECT coalesce(bp.original_eligible_amount_cents, bp.eligible_amount_cents) INTO v_e0
      FROM public.icatrix_billing_payments bp WHERE bp.commission_id = NEW.original_commission_id;
      IF coalesce(v_e0, 0) <= 0 THEN
        SELECT eligible_amount_cents INTO v_e0 FROM public.commissions WHERE id = NEW.original_commission_id;
      END IF;
      IF coalesce(v_e0, 0) <= 0 THEN v_e0 := abs(NEW.eligible_amount_cents); END IF;
      IF coalesce(v_e0, 0) <= 0 THEN RETURN NEW; END IF;

      SELECT coalesce(sum(abs(eligible_amount_cents)), 0) INTO v_r FROM public.commissions
      WHERE original_commission_id = NEW.original_commission_id AND kind = 'direct' AND amount_cents < 0;
      SELECT coalesce(sum(abs(amount_cents)), 0) INTO v_lr FROM public.commissions
      WHERE original_commission_id = v_lc.id;

      v_l0 := round(v_e0 * v_lc.percentage);
      v_target := round(v_l0::numeric * least(v_r, v_e0) / v_e0);
      v_delta := greatest(0, v_target - v_lr);
      IF v_delta <= 0 THEN RETURN NEW; END IF;

      INSERT INTO public.commissions(
        partner_id, subscription_id, referred_client_id, external_event_id, original_commission_id,
        amount_cents, eligible_amount_cents, percentage, status, reason,
        kind, source_commission_id, team_id
      ) VALUES (
        v_lc.partner_id, v_lc.subscription_id, v_lc.referred_client_id, 'leadership:' || NEW.external_event_id, v_lc.id,
        -v_delta, -abs(NEW.eligible_amount_cents), v_lc.percentage, 'reversed',
        'Reversão proporcional da comissão de liderança por reembolso da venda original',
        'leadership', NEW.id, v_lc.team_id
      )
      ON CONFLICT (external_event_id) DO NOTHING
      RETURNING id INTO v_id;
      IF v_id IS NULL THEN RETURN NEW; END IF;

      INSERT INTO public.financial_ledger(partner_id, commission_id, entry_type, amount_cents, reason, external_event_id)
      VALUES (v_lc.partner_id, v_id, 'commission_reversal', -v_delta,
        'Reversão proporcional da comissão de liderança', 'leadership:' || NEW.external_event_id);

      IF v_lc.status = 'paid' THEN
        INSERT INTO public.audit_logs(action, entity_type, entity_id, details)
        VALUES ('leadership_reversal_after_payment', 'commission', v_lc.id::text,
          jsonb_build_object('leader_id', v_lc.partner_id, 'amount_cents', v_delta, 'reversal_commission_id', v_id));
      ELSE
        PERFORM public.cancel_partner_pending_withdrawals(v_lc.partner_id,
          'Saque cancelado: reembolso de venda da equipe; solicitar novamente após revisão');
        UPDATE public.commissions SET
          amount_cents = greatest(0, v_l0 - v_target),
          eligible_amount_cents = greatest(0, v_e0 - least(v_r, v_e0)),
          status = CASE WHEN v_target >= v_l0 THEN 'reversed'::public.commission_status ELSE status END,
          reason = 'Comissão de liderança ajustada por reembolso proporcional da venda original'
        WHERE id = v_lc.id;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
    INSERT INTO public.audit_logs(action, entity_type, entity_id, details)
    VALUES ('leadership_commission_failed', 'commission', NEW.id::text,
      jsonb_build_object('error', left(v_error, 500), 'external_event_id', NEW.external_event_id));
  END;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER commissions_apply_leadership
  AFTER INSERT ON public.commissions
  FOR EACH ROW EXECUTE FUNCTION public.apply_leadership_commission();

CREATE OR REPLACE FUNCTION public.mirror_leadership_block()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_item record; v_error text;
BEGIN
  BEGIN
    FOR v_item IN
      SELECT id, partner_id FROM public.commissions
      WHERE source_commission_id = NEW.id AND kind = 'leadership' AND original_commission_id IS NULL
        AND status IN ('pending', 'eligible', 'approved')
      FOR UPDATE
    LOOP
      PERFORM public.cancel_partner_pending_withdrawals(v_item.partner_id,
        'Saque cancelado: venda da equipe em reembolso/disputa aguardando conciliação');
      UPDATE public.commissions SET status = 'blocked',
        reason = 'Venda original da equipe bloqueada; comissão de liderança aguardando conciliação'
      WHERE id = v_item.id;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
    INSERT INTO public.audit_logs(action, entity_type, entity_id, details)
    VALUES ('leadership_block_failed', 'commission', NEW.id::text, jsonb_build_object('error', left(v_error, 500)));
  END;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER commissions_mirror_leadership_block
  AFTER UPDATE OF status ON public.commissions
  FOR EACH ROW
  WHEN (NEW.kind = 'direct' AND NEW.status = 'blocked' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.mirror_leadership_block();

-- ===== Partner-facing functions =====
CREATE OR REPLACE FUNCTION public.get_leadership_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_user uuid := (select auth.uid());
  v_required integer; v_window integer; v_clients integer;
  v_team public.teams%ROWTYPE; v_has_team boolean := false;
  v_active integer := 0; v_rate numeric;
  v_members jsonb := '[]'::jsonb; v_member_of jsonb; v_tiers jsonb; v_totals jsonb;
BEGIN
  IF v_user IS NULL OR NOT (public.is_active_partner() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Conta não autorizada';
  END IF;
  v_required := public.leadership_setting('min_active_clients', 10);
  v_window := public.leadership_setting('active_window_days', 30);
  v_clients := public.leadership_active_clients(v_user);

  SELECT * INTO v_team FROM public.teams WHERE leader_id = v_user;
  v_has_team := FOUND;

  IF v_has_team THEN
    v_active := public.leadership_team_active_sellers(v_team.id);
    SELECT r.percentage INTO v_rate FROM public.leadership_rate(v_active) r;
    SELECT coalesce(jsonb_agg(m ORDER BY m->>'full_name'), '[]'::jsonb) INTO v_members FROM (
      SELECT jsonb_build_object(
        'id', p.id, 'full_name', p.full_name, 'whatsapp', coalesce(p.whatsapp, p.phone),
        'city', p.city, 'status', p.status, 'joined_at', tm.joined_at,
        'active_clients', public.leadership_active_clients(p.id),
        'new_sales', public.leadership_new_sales(p.id, v_window),
        'can_build_team', public.leadership_active_clients(p.id) >= v_required,
        'generated_cents', (
          SELECT coalesce(sum(lc.amount_cents), 0) FROM public.commissions lc
          JOIN public.commissions src ON src.id = lc.source_commission_id
          WHERE lc.partner_id = v_user AND lc.kind = 'leadership' AND lc.original_commission_id IS NULL
            AND lc.status <> 'reversed' AND src.partner_id = p.id
        )
      ) AS m
      FROM public.team_members tm JOIN public.profiles p ON p.id = tm.user_id
      WHERE tm.team_id = v_team.id AND tm.active
    ) x;
  END IF;

  SELECT jsonb_build_object('team_name', t.name, 'leader_name', lp.full_name) INTO v_member_of
  FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
  LEFT JOIN public.profiles lp ON lp.id = t.leader_id
  WHERE tm.user_id = v_user AND tm.active AND t.active;

  SELECT coalesce(jsonb_agg(jsonb_build_object('min_active_sellers', cr.min_active_sellers, 'percentage', cr.percentage) ORDER BY cr.min_active_sellers), '[]'::jsonb)
    INTO v_tiers
  FROM public.commission_rules cr
  WHERE cr.active AND cr.category = 'lideranca' AND cr.min_active_sellers IS NOT NULL
    AND cr.starts_at <= now() AND (cr.ends_at IS NULL OR cr.ends_at > now());

  SELECT jsonb_build_object(
    'pending_cents', coalesce(sum(amount_cents) FILTER (WHERE status IN ('pending', 'eligible')), 0),
    'approved_cents', coalesce(sum(amount_cents) FILTER (WHERE status = 'approved'), 0),
    'paid_cents', coalesce(sum(amount_cents) FILTER (WHERE status = 'paid'), 0)
  ) INTO v_totals
  FROM public.commissions
  WHERE partner_id = v_user AND kind = 'leadership' AND original_commission_id IS NULL;

  RETURN jsonb_build_object(
    'active_clients', v_clients,
    'required_clients', v_required,
    'window_days', v_window,
    'can_build_team', v_clients >= v_required,
    'team', CASE WHEN v_has_team THEN jsonb_build_object('id', v_team.id, 'name', v_team.name, 'invite_code', v_team.invite_code, 'active', v_team.active) ELSE NULL END,
    'member_of', v_member_of,
    'active_sellers', v_active,
    'current_percentage', coalesce(v_rate, 0),
    'tiers', v_tiers,
    'totals', v_totals,
    'members', v_members
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.create_my_team(p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_user uuid := (select auth.uid()); v_required integer; v_clients integer; v_team uuid; v_name text := trim(coalesce(p_name, ''));
BEGIN
  IF v_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND status = 'approved') THEN
    RAISE EXCEPTION 'Conta não autorizada';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'Informe um nome de equipe entre 2 e 120 caracteres';
  END IF;
  PERFORM 1 FROM public.profiles WHERE id = v_user FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.teams WHERE leader_id = v_user) THEN
    RAISE EXCEPTION 'Você já possui uma equipe';
  END IF;
  v_required := public.leadership_setting('min_active_clients', 10);
  v_clients := public.leadership_active_clients(v_user);
  IF v_clients < v_required THEN
    RAISE EXCEPTION 'A equipe é liberada com % clientes ativos; você tem %', v_required, v_clients;
  END IF;
  INSERT INTO public.teams(name, leader_id, active) VALUES (v_name, v_user, true) RETURNING id INTO v_team;
  INSERT INTO public.user_roles(user_id, role) VALUES (v_user, 'lider_comercial') ON CONFLICT (user_id, role) DO NOTHING;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (v_user, 'team_created_by_leader', 'team', v_team::text, jsonb_build_object('name', v_name, 'active_clients', v_clients));
  RETURN v_team;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.remove_my_team_member(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_user uuid := (select auth.uid()); v_team uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Conta não autorizada'; END IF;
  SELECT t.id INTO v_team FROM public.teams t
  JOIN public.team_members tm ON tm.team_id = t.id
  WHERE tm.user_id = p_user_id AND (t.leader_id = v_user OR public.is_admin());
  IF v_team IS NULL THEN RAISE EXCEPTION 'Vendedor não encontrado na sua equipe'; END IF;
  DELETE FROM public.team_members WHERE team_id = v_team AND user_id = p_user_id;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (v_user, 'team_member_removed', 'team', v_team::text, jsonb_build_object('user_id', p_user_id));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_team_invite(p_code text)
RETURNS TABLE(team_name text, leader_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT t.name, split_part(p.full_name, ' ', 1)
  FROM public.teams t JOIN public.profiles p ON p.id = t.leader_id
  WHERE t.invite_code = upper(trim(p_code)) AND t.active AND p.status = 'approved'
  LIMIT 1;
$fn$;

CREATE OR REPLACE FUNCTION public.get_admin_teams_overview()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_required integer; v_window integer;
BEGIN
  IF (select auth.uid()) IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  v_required := public.leadership_setting('min_active_clients', 10);
  v_window := public.leadership_setting('active_window_days', 30);
  RETURN jsonb_build_object(
    'required_clients', v_required,
    'window_days', v_window,
    'teams', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'active', t.active, 'invite_code', t.invite_code,
        'leader', CASE WHEN lp.id IS NULL THEN NULL ELSE jsonb_build_object('id', lp.id, 'full_name', lp.full_name, 'email', lp.email, 'status', lp.status) END,
        'active_sellers', public.leadership_team_active_sellers(t.id),
        'current_percentage', coalesce((SELECT r.percentage FROM public.leadership_rate(public.leadership_team_active_sellers(t.id)) r), 0),
        'leadership_cents', (SELECT coalesce(sum(c.amount_cents), 0) FROM public.commissions c WHERE c.team_id = t.id AND c.kind = 'leadership' AND c.original_commission_id IS NULL AND c.status <> 'reversed'),
        'members', (
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', p.id, 'full_name', p.full_name, 'email', p.email, 'status', p.status,
            'active_clients', public.leadership_active_clients(p.id),
            'new_sales', public.leadership_new_sales(p.id, v_window),
            'can_build_team', public.leadership_active_clients(p.id) >= v_required
          ) ORDER BY p.full_name), '[]'::jsonb)
          FROM public.team_members tm JOIN public.profiles p ON p.id = tm.user_id
          WHERE tm.team_id = t.id AND tm.active
        )
      ) ORDER BY t.name), '[]'::jsonb)
      FROM public.teams t LEFT JOIN public.profiles lp ON lp.id = t.leader_id
    ),
    'ready_partners', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'active_clients', public.leadership_active_clients(p.id)) ORDER BY p.full_name), '[]'::jsonb)
      FROM public.profiles p
      WHERE p.status = 'approved' AND public.leadership_active_clients(p.id) >= v_required
        AND NOT EXISTS (SELECT 1 FROM public.teams t WHERE t.leader_id = p.id)
    )
  );
END;
$fn$;

-- ===== Signup through a team invite link =====
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_segments text[] := ARRAY[]::text[];
  v_team_code text;
BEGIN
  IF jsonb_typeof(new.raw_user_meta_data->'segments') = 'array' THEN
    SELECT coalesce(
      array_agg(segment.value ORDER BY segment.ordinality),
      ARRAY[]::text[]
    )
    INTO v_segments
    FROM (
      SELECT left(trim(item.value), 80) AS value, item.ordinality
      FROM jsonb_array_elements_text(new.raw_user_meta_data->'segments')
        WITH ORDINALITY AS item(value, ordinality)
      WHERE trim(item.value) <> ''
      ORDER BY item.ordinality
      LIMIT 20
    ) AS segment;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, phone, whatsapp, city, state, country,
    experience, work_mode, segments
  )
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'whatsapp',
    new.raw_user_meta_data->>'city',
    new.raw_user_meta_data->>'state',
    coalesce(new.raw_user_meta_data->>'country', 'Brasil'),
    new.raw_user_meta_data->>'experience',
    new.raw_user_meta_data->>'work_mode',
    coalesce(v_segments, ARRAY[]::text[])
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'parceiro_comercial');

  -- Optional team invite: never allowed to block the signup itself.
  v_team_code := upper(trim(coalesce(new.raw_user_meta_data->>'team_invite_code', '')));
  IF v_team_code ~ '^EQ-[A-Z0-9]{8}$' THEN
    BEGIN
      INSERT INTO public.team_members (team_id, user_id, active)
      SELECT t.id, new.id, true
      FROM public.teams t
      JOIN public.profiles lp ON lp.id = t.leader_id
      WHERE t.invite_code = v_team_code AND t.active AND lp.status = 'approved'
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN new;
END;
$function$;

-- ===== Permissions =====
REVOKE ALL ON FUNCTION public.leadership_setting(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leadership_active_clients(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leadership_new_sales(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leadership_team_active_sellers(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leadership_rate(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_leadership_commission() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mirror_leadership_block() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_leadership_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_my_team(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_my_team_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_admin_teams_overview() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_team_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_leadership_status() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_my_team(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_my_team_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_teams_overview() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_team_invite(text) TO anon, authenticated, service_role;