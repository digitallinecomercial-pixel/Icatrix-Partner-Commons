CREATE TYPE public.app_role AS ENUM ('superadmin', 'administrador', 'gerente_comercial', 'lider_comercial', 'parceiro_comercial', 'cliente_indicado');
CREATE TYPE public.partner_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
CREATE TYPE public.opportunity_status AS ENUM ('novo_prospect', 'primeiro_contato', 'aguardando_resposta', 'interessado', 'demonstracao_agendada', 'teste_iniciado', 'conversao', 'nao_convertido', 'perdido');
CREATE TYPE public.commission_status AS ENUM ('pending', 'eligible', 'approved', 'blocked', 'paid', 'reversed');
CREATE TYPE public.withdrawal_status AS ENUM ('pending', 'approved', 'rejected', 'paid', 'cancelled');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL,
  phone text,
  whatsapp text,
  city text,
  state text,
  country text NOT NULL DEFAULT 'Brasil',
  experience text,
  segments text[] NOT NULL DEFAULT '{}',
  work_mode text,
  status public.partner_status NOT NULL DEFAULT 'pending',
  referral_code text NOT NULL UNIQUE DEFAULT ('ICX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  language text NOT NULL DEFAULT 'pt-BR',
  currency text NOT NULL DEFAULT 'BRL',
  timezone text NOT NULL DEFAULT 'America/Campo_Grande',
  rejection_reason text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  marketing boolean NOT NULL DEFAULT false,
  accepted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.consents TO authenticated;
GRANT ALL ON public.consents TO service_role;
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  leader_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  country text NOT NULL DEFAULT 'Brasil',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teams TO authenticated;
GRANT ALL ON public.teams TO service_role;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.team_members (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (team_id, user_id),
  UNIQUE (user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_members TO authenticated;
GRANT ALL ON public.team_members TO service_role;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.team_managers (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.team_managers TO authenticated;
GRANT ALL ON public.team_managers TO service_role;
ALTER TABLE public.team_managers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role((select auth.uid()), 'superadmin') OR public.has_role((select auth.uid()), 'administrador');
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.user_team_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT team_id FROM public.team_members WHERE user_id = (select auth.uid()) AND active
  UNION SELECT id FROM public.teams WHERE leader_id = (select auth.uid()) AND active
  UNION SELECT team_id FROM public.team_managers WHERE user_id = (select auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.user_team_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_team_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_access_partner(target_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT target_user_id = (select auth.uid()) OR public.is_admin() OR EXISTS (
    SELECT 1 FROM public.team_members tm
    JOIN public.teams t ON t.id = tm.team_id
    LEFT JOIN public.team_managers mgr ON mgr.team_id = t.id AND mgr.user_id = (select auth.uid())
    WHERE tm.user_id = target_user_id AND tm.active AND t.active
      AND (t.leader_id = (select auth.uid()) OR mgr.user_id = (select auth.uid()))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_access_partner(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_access_partner(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_active_partner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = (select auth.uid()) AND status = 'approved');
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_partner() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_active_partner() TO authenticated, service_role;

CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated USING (public.can_access_partner(id));
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid()) OR public.is_admin()) WITH CHECK (id = (select auth.uid()) OR public.is_admin());
CREATE POLICY roles_select ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY consents_select ON public.consents FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY consents_insert ON public.consents FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY teams_select ON public.teams FOR SELECT TO authenticated USING (public.is_admin() OR id IN (SELECT public.user_team_ids()));
CREATE POLICY teams_insert ON public.teams FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY teams_update ON public.teams FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY teams_delete ON public.teams FOR DELETE TO authenticated USING (public.is_admin());
CREATE POLICY members_select ON public.team_members FOR SELECT TO authenticated USING (public.can_access_partner(user_id) OR team_id IN (SELECT public.user_team_ids()));
CREATE POLICY members_insert ON public.team_members FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY members_update ON public.team_members FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY members_delete ON public.team_members FOR DELETE TO authenticated USING (public.is_admin());
CREATE POLICY managers_select ON public.team_managers FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY managers_insert ON public.team_managers FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY managers_delete ON public.team_managers FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.program_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.program_settings TO authenticated;
GRANT ALL ON public.program_settings TO service_role;
ALTER TABLE public.program_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY settings_select ON public.program_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY settings_insert ON public.program_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY settings_update ON public.program_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY settings_delete ON public.program_settings FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.plans (
  code text PRIMARY KEY,
  name text NOT NULL,
  price_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  region text NOT NULL DEFAULT 'Brasil',
  active boolean NOT NULL DEFAULT true
);
GRANT SELECT ON public.plans TO anon, authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY plans_public_read ON public.plans FOR SELECT TO anon, authenticated USING (active);

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  code text NOT NULL UNIQUE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  audience text,
  promo_code text,
  status text NOT NULL DEFAULT 'draft',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;
GRANT ALL ON public.campaigns TO service_role;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaigns_select ON public.campaigns FOR SELECT TO authenticated USING (public.is_admin() OR status = 'active');
CREATE POLICY campaigns_insert ON public.campaigns FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY campaigns_update ON public.campaigns FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY campaigns_delete ON public.campaigns FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  percentage numeric(7,5) NOT NULL,
  category text NOT NULL DEFAULT 'parceiro_comercial',
  campaign_code text,
  region text NOT NULL DEFAULT '*',
  priority integer NOT NULL DEFAULT 0,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commission_rules TO authenticated;
GRANT ALL ON public.commission_rules TO service_role;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY rules_select ON public.commission_rules FOR SELECT TO authenticated USING (public.is_admin() OR active);
CREATE POLICY rules_insert ON public.commission_rules FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY rules_update ON public.commission_rules FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY rules_delete ON public.commission_rules FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  establishment text NOT NULL,
  responsible_name text,
  phone text,
  email text,
  city text,
  state text,
  country text NOT NULL DEFAULT 'Brasil',
  segment text,
  source text,
  prospected_at date NOT NULL DEFAULT current_date,
  next_contact_at timestamptz,
  notes text,
  status public.opportunity_status NOT NULL DEFAULT 'novo_prospect',
  do_not_contact boolean NOT NULL DEFAULT false,
  converted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opportunities TO authenticated;
GRANT ALL ON public.opportunities TO service_role;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
CREATE POLICY opportunities_select ON public.opportunities FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));
CREATE POLICY opportunities_insert ON public.opportunities FOR INSERT TO authenticated WITH CHECK (partner_id = (select auth.uid()) AND public.is_active_partner());
CREATE POLICY opportunities_update ON public.opportunities FOR UPDATE TO authenticated USING (public.can_access_partner(partner_id)) WITH CHECK (public.can_access_partner(partner_id));
CREATE POLICY opportunities_delete ON public.opportunities FOR DELETE TO authenticated USING ((partner_id = (select auth.uid()) OR public.is_admin()) AND status NOT IN ('conversao'));
CREATE UNIQUE INDEX opportunities_partner_establishment_city_uidx ON public.opportunities (partner_id, lower(establishment), lower(coalesce(city, '')));

CREATE TABLE public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  content text NOT NULL,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.activities TO authenticated;
GRANT ALL ON public.activities TO service_role;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY activities_select ON public.activities FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));
CREATE POLICY activities_insert ON public.activities FOR INSERT TO authenticated WITH CHECK (partner_id = (select auth.uid()) AND public.is_active_partner());
CREATE POLICY activities_update ON public.activities FOR UPDATE TO authenticated USING (public.can_access_partner(partner_id)) WITH CHECK (public.can_access_partner(partner_id));
CREATE POLICY activities_delete ON public.activities FOR DELETE TO authenticated USING (partner_id = (select auth.uid()) OR public.is_admin());

CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_code text,
  visitor_token text NOT NULL,
  clicked_at timestamptz NOT NULL DEFAULT now(),
  converted_at timestamptz
);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY referrals_select ON public.referrals FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));

CREATE TABLE public.referred_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  referral_id uuid REFERENCES public.referrals(id) ON DELETE SET NULL,
  opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE SET NULL,
  business_name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  external_customer_id text UNIQUE,
  attribution_status text NOT NULL DEFAULT 'active',
  attribution_source text NOT NULL DEFAULT 'referral_link',
  first_referred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.referred_clients TO authenticated;
GRANT ALL ON public.referred_clients TO service_role;
ALTER TABLE public.referred_clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY clients_select ON public.referred_clients FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));
CREATE POLICY clients_insert ON public.referred_clients FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY clients_update ON public.referred_clients FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE UNIQUE INDEX referred_clients_email_uidx ON public.referred_clients (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referred_client_id uuid NOT NULL REFERENCES public.referred_clients(id) ON DELETE RESTRICT,
  external_subscription_id text NOT NULL UNIQUE,
  external_customer_id text NOT NULL,
  plan_code text REFERENCES public.plans(code) ON DELETE RESTRICT,
  status text NOT NULL,
  started_at timestamptz,
  cancelled_at timestamptz,
  current_period_end timestamptz,
  attribution_source text NOT NULL DEFAULT 'external_webhook',
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY subscriptions_select ON public.subscriptions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.referred_clients rc WHERE rc.id = referred_client_id AND public.can_access_partner(rc.partner_id)));
CREATE POLICY subscriptions_insert ON public.subscriptions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY subscriptions_update ON public.subscriptions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'received',
  error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
GRANT SELECT ON public.webhook_events TO authenticated;
GRANT ALL ON public.webhook_events TO service_role;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhook_events_select ON public.webhook_events FOR SELECT TO authenticated USING (public.is_admin());

CREATE TABLE public.withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_cents bigint NOT NULL,
  status public.withdrawal_status NOT NULL DEFAULT 'pending',
  receiving_key_type text,
  receiving_key text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  paid_at timestamptz,
  receipt_url text,
  rejection_reason text
);
GRANT SELECT ON public.withdrawals TO authenticated;
GRANT ALL ON public.withdrawals TO service_role;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
CREATE POLICY withdrawals_select ON public.withdrawals FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));

CREATE TABLE public.commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE RESTRICT,
  referred_client_id uuid REFERENCES public.referred_clients(id) ON DELETE RESTRICT,
  external_event_id text NOT NULL UNIQUE,
  rule_id uuid REFERENCES public.commission_rules(id) ON DELETE RESTRICT,
  original_commission_id uuid REFERENCES public.commissions(id) ON DELETE RESTRICT,
  amount_cents bigint NOT NULL,
  eligible_amount_cents bigint NOT NULL,
  percentage numeric(7,5) NOT NULL,
  status public.commission_status NOT NULL DEFAULT 'pending',
  reason text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.commissions TO authenticated;
GRANT ALL ON public.commissions TO service_role;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY commissions_select ON public.commissions FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));

CREATE TABLE public.withdrawal_items (
  withdrawal_id uuid NOT NULL REFERENCES public.withdrawals(id) ON DELETE CASCADE,
  commission_id uuid NOT NULL UNIQUE REFERENCES public.commissions(id) ON DELETE RESTRICT,
  PRIMARY KEY (withdrawal_id, commission_id)
);
GRANT SELECT ON public.withdrawal_items TO authenticated;
GRANT ALL ON public.withdrawal_items TO service_role;
ALTER TABLE public.withdrawal_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY withdrawal_items_select ON public.withdrawal_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.withdrawals w WHERE w.id = withdrawal_id AND public.can_access_partner(w.partner_id)));

CREATE TABLE public.financial_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  commission_id uuid REFERENCES public.commissions(id) ON DELETE RESTRICT,
  withdrawal_id uuid REFERENCES public.withdrawals(id) ON DELETE RESTRICT,
  entry_type text NOT NULL,
  amount_cents bigint NOT NULL,
  reason text NOT NULL,
  external_event_id text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.financial_ledger TO authenticated;
GRANT ALL ON public.financial_ledger TO service_role;
ALTER TABLE public.financial_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_select ON public.financial_ledger FOR SELECT TO authenticated USING (public.can_access_partner(partner_id));

CREATE TABLE public.commission_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commission_id uuid NOT NULL REFERENCES public.commissions(id) ON DELETE RESTRICT,
  previous_status public.commission_status,
  new_status public.commission_status NOT NULL,
  reason text NOT NULL,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.commission_status_history TO authenticated;
GRANT ALL ON public.commission_status_history TO service_role;
ALTER TABLE public.commission_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY commission_history_select ON public.commission_status_history FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = commission_id AND public.can_access_partner(c.partner_id)));

CREATE TABLE public.trainings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  duration_minutes integer NOT NULL DEFAULT 10,
  video_url text,
  content text NOT NULL,
  material_url text,
  quiz_questions jsonb NOT NULL DEFAULT '[]',
  passing_score integer NOT NULL DEFAULT 70,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trainings TO authenticated;
GRANT ALL ON public.trainings TO service_role;
ALTER TABLE public.trainings ENABLE ROW LEVEL SECURITY;
CREATE POLICY trainings_select ON public.trainings FOR SELECT TO authenticated USING (published OR public.is_admin());
CREATE POLICY trainings_insert ON public.trainings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY trainings_update ON public.trainings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY trainings_delete ON public.trainings FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.training_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE CASCADE,
  progress_percent integer NOT NULL DEFAULT 0,
  quiz_score integer,
  completed_at timestamptz,
  certificate_code text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, training_id)
);
GRANT SELECT ON public.training_progress TO authenticated;
GRANT ALL ON public.training_progress TO service_role;
ALTER TABLE public.training_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY progress_select ON public.training_progress FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin() OR public.can_access_partner(user_id));

CREATE TABLE public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  type text NOT NULL,
  file_url text,
  content text,
  tag text,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;
GRANT ALL ON public.materials TO service_role;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY materials_select ON public.materials FOR SELECT TO authenticated USING (published OR public.is_admin());
CREATE POLICY materials_insert ON public.materials FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY materials_update ON public.materials FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY materials_delete ON public.materials FOR DELETE TO authenticated USING (public.is_admin());

CREATE TABLE public.material_downloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  downloaded_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.material_downloads TO authenticated;
GRANT ALL ON public.material_downloads TO service_role;
ALTER TABLE public.material_downloads ENABLE ROW LEVEL SECURITY;
CREATE POLICY downloads_select ON public.material_downloads FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY downloads_insert ON public.material_downloads FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.privacy_requests TO authenticated;
GRANT ALL ON public.privacy_requests TO service_role;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY privacy_requests_select ON public.privacy_requests FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.is_admin());
CREATE POLICY privacy_requests_insert ON public.privacy_requests FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY privacy_requests_update ON public.privacy_requests FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_select ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin());

CREATE INDEX profiles_status_idx ON public.profiles (status, created_at DESC);
CREATE INDEX user_roles_user_idx ON public.user_roles (user_id, role);
CREATE INDEX consents_user_idx ON public.consents (user_id, accepted_at DESC);
CREATE INDEX teams_leader_idx ON public.teams (leader_id);
CREATE INDEX team_members_user_idx ON public.team_members (user_id, team_id);
CREATE INDEX team_managers_user_idx ON public.team_managers (user_id, team_id);
CREATE INDEX opportunities_partner_idx ON public.opportunities (partner_id, created_at DESC);
CREATE INDEX opportunities_next_contact_idx ON public.opportunities (partner_id, next_contact_at);
CREATE INDEX activities_partner_idx ON public.activities (partner_id, created_at DESC);
CREATE INDEX activities_opportunity_idx ON public.activities (opportunity_id, created_at DESC);
CREATE INDEX referrals_partner_idx ON public.referrals (partner_id, clicked_at DESC);
CREATE INDEX referred_clients_partner_idx ON public.referred_clients (partner_id, created_at DESC);
CREATE INDEX subscriptions_client_idx ON public.subscriptions (referred_client_id);
CREATE INDEX subscriptions_customer_idx ON public.subscriptions (external_customer_id);
CREATE INDEX commissions_partner_idx ON public.commissions (partner_id, created_at DESC);
CREATE INDEX commissions_subscription_idx ON public.commissions (subscription_id);
CREATE INDEX withdrawals_partner_idx ON public.withdrawals (partner_id, requested_at DESC);
CREATE INDEX ledger_partner_idx ON public.financial_ledger (partner_id, created_at DESC);
CREATE INDEX trainings_published_idx ON public.trainings (published, sort_order);
CREATE INDEX progress_user_idx ON public.training_progress (user_id, updated_at DESC);
CREATE INDEX materials_published_idx ON public.materials (published, created_at DESC);
CREATE INDEX audit_created_idx ON public.audit_logs (created_at DESC);

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER teams_updated BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER campaigns_updated BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER opportunities_updated BEFORE UPDATE ON public.opportunities FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER clients_updated BEFORE UPDATE ON public.referred_clients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER subscriptions_updated BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trainings_updated BEFORE UPDATE ON public.trainings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER materials_updated BEFORE UPDATE ON public.materials FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, whatsapp, city, state, country, experience, work_mode)
  VALUES (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.email, ''), new.raw_user_meta_data->>'phone', new.raw_user_meta_data->>'whatsapp', new.raw_user_meta_data->>'city', new.raw_user_meta_data->>'state', coalesce(new.raw_user_meta_data->>'country', 'Brasil'), new.raw_user_meta_data->>'experience', new.raw_user_meta_data->>'work_mode');
  INSERT INTO public.user_roles (user_id, role) VALUES (new.id, 'parceiro_comercial');
  RETURN new;
END;
$$;
CREATE TRIGGER on_auth_user_created_partners AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.protect_profile_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (select auth.uid()) IS NOT NULL AND NOT public.is_admin() AND (
    NEW.status IS DISTINCT FROM OLD.status OR NEW.referral_code IS DISTINCT FROM OLD.referral_code OR
    NEW.email IS DISTINCT FROM OLD.email OR NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
  ) THEN RAISE EXCEPTION 'Somente administradores podem alterar status, código e aprovação'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_profile_update BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

CREATE OR REPLACE FUNCTION public.audit_profile_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ((select auth.uid()), 'partner_status_changed', 'profile', OLD.id::text, jsonb_build_object('from', OLD.status, 'to', NEW.status, 'reason', NEW.rejection_reason));
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER audit_profile_status AFTER UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.audit_profile_status();

CREATE OR REPLACE FUNCTION public.get_referral_partner(p_code text)
RETURNS TABLE (full_name text, referral_code text, city text, state text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.full_name, p.referral_code, p.city, p.state FROM public.profiles p WHERE p.referral_code = upper(trim(p_code)) AND p.status = 'approved' LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_referral_partner(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_referral_partner(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.register_referral_click(p_code text, p_campaign text, p_visitor_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_partner uuid; v_referral uuid;
BEGIN
  IF length(trim(coalesce(p_visitor_token, ''))) < 16 OR length(p_visitor_token) > 100 THEN RAISE EXCEPTION 'Identificador de visita inválido'; END IF;
  SELECT id INTO v_partner FROM public.profiles WHERE referral_code = upper(trim(p_code)) AND status = 'approved';
  IF v_partner IS NULL THEN RAISE EXCEPTION 'Link de indicação inválido ou inativo'; END IF;
  INSERT INTO public.referrals (partner_id, campaign_code, visitor_token) VALUES (v_partner, nullif(left(trim(coalesce(p_campaign, '')), 60), ''), left(p_visitor_token, 100)) RETURNING id INTO v_referral;
  RETURN v_referral;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_referral_click(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.register_referral_click(text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.register_referred_lead(p_code text, p_business text, p_contact text, p_email text, p_phone text, p_referral_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_partner uuid; v_client uuid; v_existing uuid;
BEGIN
  IF length(trim(p_business)) < 2 OR length(p_business) > 160 OR length(trim(p_contact)) < 2 OR length(p_contact) > 160 OR length(trim(p_email)) > 255 OR position('@' in p_email) < 2 THEN RAISE EXCEPTION 'Revise os dados informados'; END IF;
  SELECT id INTO v_partner FROM public.profiles WHERE referral_code = upper(trim(p_code)) AND status = 'approved';
  IF v_partner IS NULL THEN RAISE EXCEPTION 'Link de indicação inválido ou inativo'; END IF;
  SELECT id INTO v_existing FROM public.referred_clients WHERE lower(email) = lower(trim(p_email));
  IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
  INSERT INTO public.referred_clients (partner_id, referral_id, business_name, contact_name, email, phone, attribution_source)
  VALUES (v_partner, p_referral_id, left(trim(p_business), 160), left(trim(p_contact), 160), lower(trim(p_email)), nullif(left(trim(coalesce(p_phone, '')), 40), ''), 'referral_link') RETURNING id INTO v_client;
  IF p_referral_id IS NOT NULL THEN UPDATE public.referrals SET converted_at = now() WHERE id = p_referral_id AND partner_id = v_partner; END IF;
  RETURN v_client;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_referred_lead(text, text, text, text, text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.register_referred_lead(text, text, text, text, text, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_withdrawal(p_amount_cents bigint, p_key_type text, p_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := (select auth.uid()); v_min bigint; v_available bigint; v_withdrawal uuid;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND status = 'approved') THEN RAISE EXCEPTION 'Conta não autorizada'; END IF;
  SELECT id FROM public.profiles WHERE id = v_user FOR UPDATE;
  SELECT coalesce((value->>'minimum_withdrawal_cents')::bigint, 10000) INTO v_min FROM public.program_settings WHERE key = 'finance';
  v_min := coalesce(v_min, 10000);
  IF p_amount_cents < v_min OR p_amount_cents > 100000000 THEN RAISE EXCEPTION 'O valor mínimo para saque é % centavos', v_min; END IF;
  IF p_key_type NOT IN ('pix', 'bank_transfer') OR length(trim(coalesce(p_key, ''))) < 3 OR length(p_key) > 180 THEN RAISE EXCEPTION 'Informe uma chave de recebimento válida'; END IF;
  SELECT coalesce(sum(c.amount_cents), 0) INTO v_available FROM public.commissions c LEFT JOIN public.withdrawal_items wi ON wi.commission_id = c.id WHERE c.partner_id = v_user AND c.status = 'approved' AND c.amount_cents > 0 AND wi.commission_id IS NULL;
  IF p_amount_cents > v_available THEN RAISE EXCEPTION 'Saldo aprovado disponível insuficiente'; END IF;
  INSERT INTO public.withdrawals (partner_id, amount_cents, receiving_key_type, receiving_key) VALUES (v_user, p_amount_cents, p_key_type, trim(p_key)) RETURNING id INTO v_withdrawal;
  WITH available AS (
    SELECT c.id, c.amount_cents, sum(c.amount_cents) OVER (ORDER BY c.approved_at, c.id) AS running_total
    FROM public.commissions c LEFT JOIN public.withdrawal_items wi ON wi.commission_id = c.id
    WHERE c.partner_id = v_user AND c.status = 'approved' AND c.amount_cents > 0 AND wi.commission_id IS NULL
  ), selected AS (
    SELECT id, amount_cents, running_total, lag(running_total, 1, 0) OVER () AS prior_total FROM available WHERE running_total - amount_cents < p_amount_cents
  ), inserted AS (
    INSERT INTO public.withdrawal_items (withdrawal_id, commission_id) SELECT v_withdrawal, id FROM selected RETURNING commission_id
  ) SELECT coalesce(sum(c.amount_cents), 0) INTO v_available FROM inserted i JOIN public.commissions c ON c.id = i.commission_id;
  IF v_available <> p_amount_cents THEN RAISE EXCEPTION 'Solicite um valor igual à soma de comissões disponíveis: % centavos', v_available; END IF;
  INSERT INTO public.financial_ledger (partner_id, withdrawal_id, entry_type, amount_cents, reason, created_by) VALUES (v_user, v_withdrawal, 'withdrawal_reserved', -p_amount_cents, 'Saldo reservado para solicitação de saque', v_user);
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details) VALUES (v_user, 'withdrawal_requested', 'withdrawal', v_withdrawal::text, jsonb_build_object('amount_cents', p_amount_cents));
  RETURN v_withdrawal;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_withdrawal(bigint, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(bigint, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_commission_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.commission_status_history (commission_id, previous_status, new_status, reason, actor_id) VALUES (NEW.id, OLD.status, NEW.status, NEW.reason, (select auth.uid()));
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER commission_status_audit AFTER UPDATE ON public.commissions FOR EACH ROW EXECUTE FUNCTION public.record_commission_status();

CREATE OR REPLACE FUNCTION public.set_commission_status(p_id uuid, p_status public.commission_status, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old public.commission_status;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  SELECT status INTO v_old FROM public.commissions WHERE id = p_id FOR UPDATE;
  IF v_old IS NULL THEN RAISE EXCEPTION 'Comissão não encontrada'; END IF;
  IF p_status = 'paid' OR p_status = 'reversed' OR v_old IN ('paid', 'reversed') THEN RAISE EXCEPTION 'Transição financeira não permitida'; END IF;
  IF NOT (v_old = p_status OR (v_old = 'pending' AND p_status IN ('eligible', 'blocked')) OR (v_old = 'eligible' AND p_status IN ('approved', 'blocked')) OR (v_old = 'approved' AND p_status = 'blocked') OR (v_old = 'blocked' AND p_status = 'eligible')) THEN RAISE EXCEPTION 'Transição de status inválida'; END IF;
  UPDATE public.commissions SET status = p_status, reason = left(trim(p_reason), 500), approved_at = CASE WHEN p_status = 'approved' THEN now() ELSE approved_at END WHERE id = p_id;
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ((select auth.uid()), 'commission_status_changed', 'commission', p_id::text, jsonb_build_object('from', v_old, 'to', p_status, 'reason', p_reason));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_commission_status(uuid, public.commission_status, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_commission_status(uuid, public.commission_status, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.review_withdrawal(p_id uuid, p_status public.withdrawal_status, p_reason text, p_receipt_url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_partner uuid; v_amount bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  SELECT partner_id, amount_cents INTO v_partner, v_amount FROM public.withdrawals WHERE id = p_id AND status IN ('pending', 'approved') FOR UPDATE;
  IF v_partner IS NULL THEN RAISE EXCEPTION 'Saque não encontrado ou já concluído'; END IF;
  IF p_status NOT IN ('approved', 'rejected', 'paid') THEN RAISE EXCEPTION 'Status inválido'; END IF;
  UPDATE public.withdrawals SET status = p_status, reviewed_by = (select auth.uid()), reviewed_at = now(), rejection_reason = nullif(left(trim(coalesce(p_reason, '')), 500), ''), receipt_url = nullif(trim(coalesce(p_receipt_url, '')), ''), paid_at = CASE WHEN p_status = 'paid' THEN now() ELSE NULL END WHERE id = p_id;
  IF p_status = 'paid' THEN
    UPDATE public.commissions SET status = 'paid', paid_at = now(), reason = 'Pago por solicitação de saque ' || p_id::text WHERE id IN (SELECT commission_id FROM public.withdrawal_items WHERE withdrawal_id = p_id);
    INSERT INTO public.financial_ledger (partner_id, withdrawal_id, entry_type, amount_cents, reason, created_by) VALUES (v_partner, p_id, 'withdrawal_paid', 0, 'Pagamento confirmado com comprovante administrativo', (select auth.uid()));
  ELSIF p_status = 'rejected' THEN
    DELETE FROM public.withdrawal_items WHERE withdrawal_id = p_id;
    INSERT INTO public.financial_ledger (partner_id, withdrawal_id, entry_type, amount_cents, reason, created_by) VALUES (v_partner, p_id, 'withdrawal_released', v_amount, 'Reserva de saque liberada: ' || coalesce(p_reason, 'rejeitado'), (select auth.uid()));
  END IF;
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details) VALUES ((select auth.uid()), 'withdrawal_' || p_status, 'withdrawal', p_id::text, jsonb_build_object('reason', p_reason, 'receipt_url', p_receipt_url));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.review_withdrawal(uuid, public.withdrawal_status, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_withdrawal(uuid, public.withdrawal_status, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prevent_ledger_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'O livro-razão financeiro é imutável'; END;
$$;
CREATE TRIGGER ledger_immutable BEFORE UPDATE OR DELETE ON public.financial_ledger FOR EACH ROW EXECUTE FUNCTION public.prevent_ledger_mutation();

CREATE OR REPLACE FUNCTION public.submit_training(p_training_id uuid, p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := (select auth.uid()); v_total integer; v_correct integer; v_score integer; v_pass integer; v_certificate text;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND status = 'approved') THEN RAISE EXCEPTION 'Conta não autorizada'; END IF;
  IF jsonb_typeof(p_answers) <> 'array' THEN RAISE EXCEPTION 'Respostas inválidas'; END IF;
  SELECT jsonb_array_length(quiz_questions), passing_score INTO v_total, v_pass FROM public.trainings WHERE id = p_training_id AND published;
  IF v_total IS NULL OR v_total = 0 THEN RAISE EXCEPTION 'Avaliação indisponível'; END IF;
  SELECT count(*) INTO v_correct FROM jsonb_array_elements((SELECT quiz_questions FROM public.trainings WHERE id = p_training_id)) WITH ORDINALITY AS q(question, position) WHERE p_answers->>(q.position - 1) = q.question->>'correctIndex';
  v_score := round((v_correct::numeric / v_total) * 100);
  IF v_score >= v_pass THEN v_certificate := 'ICX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)); END IF;
  INSERT INTO public.training_progress (user_id, training_id, progress_percent, quiz_score, completed_at, certificate_code)
  VALUES (v_user, p_training_id, CASE WHEN v_score >= v_pass THEN 100 ELSE 80 END, v_score, CASE WHEN v_score >= v_pass THEN now() ELSE NULL END, v_certificate)
  ON CONFLICT (user_id, training_id) DO UPDATE SET progress_percent = EXCLUDED.progress_percent, quiz_score = EXCLUDED.quiz_score, completed_at = COALESCE(public.training_progress.completed_at, EXCLUDED.completed_at), certificate_code = COALESCE(public.training_progress.certificate_code, EXCLUDED.certificate_code), updated_at = now();
  RETURN jsonb_build_object('score', v_score, 'passed', v_score >= v_pass, 'certificate_code', v_certificate);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.submit_training(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_training(uuid, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.process_billing_event(p_event_id text, p_event_type text, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_event uuid; v_object jsonb; v_client uuid; v_subscription uuid; v_partner uuid; v_rule uuid;
  v_rate numeric(7,5); v_eligible bigint; v_amount bigint; v_commission uuid; v_original uuid;
  v_status text := 'processed'; v_error text;
BEGIN
  IF length(trim(coalesce(p_event_id, ''))) < 3 OR length(p_event_id) > 255 THEN RAISE EXCEPTION 'Evento inválido'; END IF;
  INSERT INTO public.webhook_events (event_id, event_type, payload) VALUES (p_event_id, p_event_type, p_payload) ON CONFLICT (event_id) DO NOTHING RETURNING id INTO v_event;
  IF v_event IS NULL THEN RETURN jsonb_build_object('status', 'duplicate'); END IF;
  v_object := p_payload->'data'->'object';
  IF p_event_type IN ('customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted') THEN
    SELECT id INTO v_client FROM public.referred_clients WHERE external_customer_id = v_object->>'customer';
    IF v_client IS NULL THEN v_status := 'needs_review'; v_error := 'Cliente externo ainda não conciliado com um parceiro';
    ELSE
      INSERT INTO public.subscriptions (referred_client_id, external_subscription_id, external_customer_id, plan_code, status, started_at, cancelled_at, current_period_end, metadata)
      VALUES (v_client, v_object->>'id', v_object->>'customer', nullif(v_object->'metadata'->>'plan_code', ''), coalesce(v_object->>'status', 'incomplete'), to_timestamp(nullif(v_object->>'start_date', '')::bigint), to_timestamp(nullif(v_object->>'canceled_at', '')::bigint), to_timestamp(nullif(v_object->>'current_period_end', '')::bigint), coalesce(v_object->'metadata', '{}'))
      ON CONFLICT (external_subscription_id) DO UPDATE SET status = EXCLUDED.status, cancelled_at = EXCLUDED.cancelled_at, current_period_end = EXCLUDED.current_period_end, metadata = EXCLUDED.metadata, updated_at = now();
    END IF;
  ELSIF p_event_type = 'invoice.paid' THEN
    v_eligible := coalesce(nullif(v_object->>'total_excluding_tax', '')::bigint, nullif(v_object->>'amount_paid', '')::bigint, 0);
    SELECT s.id, rc.partner_id INTO v_subscription, v_partner FROM public.subscriptions s JOIN public.referred_clients rc ON rc.id = s.referred_client_id WHERE s.external_subscription_id = v_object->>'subscription';
    IF v_subscription IS NULL AND v_object->>'customer' IS NOT NULL THEN
      SELECT id, partner_id INTO v_client, v_partner FROM public.referred_clients WHERE external_customer_id = v_object->>'customer';
      IF v_client IS NOT NULL THEN
        INSERT INTO public.subscriptions (referred_client_id, external_subscription_id, external_customer_id, status, metadata)
        VALUES (v_client, v_object->>'subscription', v_object->>'customer', 'active', coalesce(v_object->'metadata', '{}')) ON CONFLICT (external_subscription_id) DO UPDATE SET status = 'active', updated_at = now() RETURNING id INTO v_subscription;
      END IF;
    END IF;
    IF v_eligible <= 0 THEN v_status := 'processed'; v_error := 'Sem receita efetivamente recebida elegível';
    ELSIF v_subscription IS NULL OR v_partner IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_partner AND status = 'approved') THEN v_status := 'needs_review'; v_error := 'Assinatura ou parceiro elegível não identificado; conciliação necessária';
    ELSE
      SELECT cr.id, cr.percentage INTO v_rule, v_rate FROM public.commission_rules cr JOIN public.profiles p ON p.id = v_partner WHERE cr.active AND cr.category = 'parceiro_comercial' AND (cr.region = '*' OR cr.region = p.country) AND cr.starts_at <= now() AND (cr.ends_at IS NULL OR cr.ends_at > now()) ORDER BY cr.priority DESC, cr.created_at DESC LIMIT 1;
      IF v_rule IS NULL THEN v_status := 'needs_review'; v_error := 'Nenhuma regra de comissão vigente';
      ELSE
        v_amount := round(v_eligible * v_rate);
        INSERT INTO public.commissions (partner_id, subscription_id, referred_client_id, external_event_id, rule_id, amount_cents, eligible_amount_cents, percentage, status, reason)
        SELECT v_partner, v_subscription, s.referred_client_id, p_event_id, v_rule, v_amount, v_eligible, v_rate, 'pending', 'Pagamento confirmado; aguardando prazo de elegibilidade' FROM public.subscriptions s WHERE s.id = v_subscription ON CONFLICT (external_event_id) DO NOTHING RETURNING id INTO v_commission;
        IF v_commission IS NOT NULL THEN INSERT INTO public.financial_ledger (partner_id, commission_id, entry_type, amount_cents, reason, external_event_id) VALUES (v_partner, v_commission, 'commission_earned', v_amount, 'Comissão calculada no servidor sobre receita elegível', p_event_id); END IF;
      END IF;
    END IF;
  ELSIF p_event_type = 'invoice.payment_failed' THEN
    UPDATE public.subscriptions SET status = 'past_due', updated_at = now() WHERE external_subscription_id = v_object->>'subscription' RETURNING id INTO v_subscription;
    IF v_subscription IS NOT NULL THEN UPDATE public.commissions SET status = 'blocked', reason = 'Pagamento recusado ou inadimplência' WHERE subscription_id = v_subscription AND status IN ('pending', 'eligible'); END IF;
  ELSIF p_event_type IN ('charge.refunded', 'invoice.payment_refunded') THEN
    SELECT c.id, c.partner_id, c.percentage INTO v_original, v_partner, v_rate FROM public.commissions c LEFT JOIN public.subscriptions s ON s.id = c.subscription_id WHERE (s.external_subscription_id = v_object->>'subscription' OR c.external_event_id = v_object->>'invoice') AND c.amount_cents > 0 AND c.status <> 'reversed' ORDER BY c.created_at DESC LIMIT 1;
    IF v_original IS NULL THEN v_status := 'needs_review'; v_error := 'Comissão original não localizada para estorno';
    ELSE
      v_eligible := coalesce(nullif(v_object->>'amount_refunded', '')::bigint, nullif(v_object->>'total', '')::bigint, 0);
      v_amount := -round(v_eligible * v_rate);
      INSERT INTO public.commissions (partner_id, referred_client_id, external_event_id, original_commission_id, amount_cents, eligible_amount_cents, percentage, status, reason)
      SELECT v_partner, c.referred_client_id, p_event_id, v_original, v_amount, v_eligible, v_rate, 'reversed', 'Ajuste compensatório por reembolso ou estorno' FROM public.commissions c WHERE c.id = v_original ON CONFLICT (external_event_id) DO NOTHING RETURNING id INTO v_commission;
      IF v_commission IS NOT NULL THEN INSERT INTO public.financial_ledger (partner_id, commission_id, entry_type, amount_cents, reason, external_event_id) VALUES (v_partner, v_commission, 'commission_reversal', v_amount, 'Estorno registrado sem apagar o histórico original', p_event_id); END IF;
    END IF;
  ELSE v_status := 'ignored';
  END IF;
  UPDATE public.webhook_events SET status = v_status, error = v_error, processed_at = now() WHERE id = v_event;
  RETURN jsonb_build_object('status', v_status, 'message', v_error);
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
  IF v_event IS NOT NULL THEN UPDATE public.webhook_events SET status = 'failed', error = left(v_error, 1000), processed_at = now() WHERE id = v_event; END IF;
  RETURN jsonb_build_object('status', 'failed', 'message', v_error);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.process_billing_event(text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_billing_event(text, text, jsonb) TO service_role;

INSERT INTO public.program_settings (key, value, description) VALUES
  ('program', '{"locale":"pt-BR","currency":"BRL","timezone":"America/Campo_Grande","attribution_days":60,"attribution_model":"first_valid_partner"}', 'Configurações regionais e de atribuição do programa'),
  ('finance', '{"minimum_withdrawal_cents":10000,"payout_day":10,"automatic_transfers":false}', 'Regras de saque e calendário de pagamentos');
INSERT INTO public.plans (code, name, price_cents) VALUES ('start', 'Start', 8990), ('profissional', 'Profissional', 17900);
INSERT INTO public.commission_rules (name, percentage, category, priority) VALUES ('Comissão comercial padrão', 0.30, 'parceiro_comercial', 100);

INSERT INTO public.trainings (slug, title, description, category, sort_order, duration_minutes, content, quiz_questions, published) VALUES
  ('conhecendo-icatrix', 'Conhecendo o ICATRIX', 'Proposta de valor, público e funcionamento essencial do produto.', 'Fundamentos', 10, 12, 'O ICATRIX deve ser apresentado a partir do problema do estabelecimento, não de uma lista de funcionalidades. Descubra rotina, público e objetivo; mostre como a plataforma organiza a experiência digital; e conecte cada recurso a um resultado observável. Nunca prometa retorno garantido.', '[{"question":"Qual deve ser o ponto de partida da apresentação?","options":["A lista de funcionalidades","O problema e o objetivo do estabelecimento","O desconto","A concorrência"],"correctIndex":1}]', true),
  ('demonstracao-produto', 'Demonstração do produto', 'Roteiro consultivo para demonstrações objetivas.', 'Vendas', 20, 15, 'Prepare uma demonstração de vinte minutos: cinco para diagnóstico, dez para o fluxo principal e cinco para próximos passos. Use exemplos do segmento do prospect, confirme entendimento e registre dúvidas sem improvisar respostas técnicas.', '[{"question":"Qual é a sequência recomendada?","options":["Preço, contrato e cadastro","Diagnóstico, fluxo principal e próximos passos","Funcionalidades, concorrentes e desconto","Cadastro, cobrança e treinamento"],"correctIndex":1}]', true),
  ('como-prospectar', 'Como prospectar', 'Pesquisa, priorização e registro responsável de oportunidades.', 'Prospecção', 30, 14, 'Monte uma lista própria com base em segmentos e cidades que você conhece. Use fontes públicas e legítimas, registre a origem e personalize a abordagem. Não importe listas sem base legal e interrompa contatos quando houver solicitação.', '[{"question":"Como montar uma lista responsável?","options":["Comprar contatos","Copiar listas públicas indiscriminadamente","Usar fontes legítimas e personalizar","Enviar mensagens em massa"],"correctIndex":2}]', true),
  ('prospeccao-whatsapp', 'Prospecção por WhatsApp', 'Mensagens curtas, consentimento e follow-up sem spam.', 'Canais', 40, 10, 'Apresente-se, informe que você é parceiro comercial remunerado do ICATRIX e explique por que escolheu aquele estabelecimento. Faça uma pergunta simples e peça permissão para enviar a apresentação. Respeite horário comercial e qualquer pedido de não contato.', '[{"question":"O que fazer diante de um pedido de não contato?","options":["Insistir por outro número","Agendar nova tentativa","Respeitar e marcar não contato","Enviar apenas material"],"correctIndex":2}]', true),
  ('prospeccao-instagram', 'Prospecção por Instagram', 'Pesquisa e abordagem personalizada em redes sociais.', 'Canais', 50, 10, 'Observe conteúdo, posicionamento e presença digital antes da abordagem. Comente um aspecto real do negócio e proponha uma conversa breve. Evite automação, mensagens genéricas e volume que caracterize spam.', '[{"question":"Uma boa abordagem começa com…","options":["Mensagem genérica em massa","Contexto real do negócio","Link sem apresentação","Cobrança de resposta"],"correctIndex":1}]', true),
  ('prospeccao-presencial', 'Prospecção presencial', 'Visitas respeitosas e diagnóstico no ponto de venda.', 'Canais', 60, 12, 'Escolha horários de menor movimento, apresente-se ao responsável e peça alguns minutos. Observe a operação sem atrapalhar clientes. Ao final, combine um próximo passo objetivo e registre a atividade no CRM.', '[{"question":"Qual horário é preferível?","options":["Pico de movimento","Fechamento sem aviso","Menor movimento, com permissão","Qualquer horário"],"correctIndex":2}]', true),
  ('abordar-proprietarios', 'Como abordar proprietários', 'Conversas sobre prioridades, eficiência e decisão.', 'Vendas', 70, 11, 'Proprietários precisam entender impacto e esforço. Pergunte o que hoje consome tempo, como clientes encontram o negócio e qual melhoria seria prioritária. Use linguagem direta e não minimize a decisão de investimento.', '[{"question":"O proprietário precisa entender principalmente…","options":["Impacto e esforço","Todos os detalhes técnicos","A estrutura do banco","O código do produto"],"correctIndex":0}]', true),
  ('responder-objecoes', 'Como responder objeções', 'Escuta, validação e resposta sem pressão.', 'Vendas', 80, 13, 'Ouça até o fim, confirme a objeção e responda somente o que foi perguntado. Para falta de tempo, proponha uma demonstração curta; para preço, retome valor e escopo; para dúvidas técnicas, registre e busque resposta oficial.', '[{"question":"Diante de dúvida técnica desconhecida, você deve…","options":["Improvisar","Prometer uma funcionalidade","Registrar e buscar resposta oficial","Ignorar"],"correctIndex":2}]', true),
  ('fechar-assinatura', 'Como fechar uma assinatura', 'Próximos passos transparentes e registro da conversão.', 'Fechamento', 90, 12, 'Confirme plano, preço vigente, condições de trial e responsável pela decisão antes de orientar o cadastro oficial. Não altere preços nem prometa condições inexistentes. Registre a oportunidade como conversão somente após confirmação válida.', '[{"question":"Quando marcar conversão?","options":["Após o primeiro contato","Após confirmar uma assinatura válida","Ao enviar o link","Quando o prospect responde"],"correctIndex":1}]', true),
  ('acompanhamento', 'Como fazer acompanhamento', 'Cadência útil, lembretes e histórico no CRM.', 'Pós-venda', 100, 10, 'Combine cada próximo contato com data e motivo. Compartilhe apenas materiais relevantes, registre interações e encerre a cadência quando não houver interesse. Um bom follow-up retoma o contexto e facilita a decisão.', '[{"question":"Todo follow-up deve ter…","options":["Nova cobrança","Data e motivo combinados","Mensagem idêntica","Desconto"],"correctIndex":1}]', true),
  ('desenvolver-equipes', 'Como desenvolver equipes', 'Liderança baseada em acompanhamento e vendas reais.', 'Liderança', 110, 16, 'A liderança comercial acompanha qualidade do funil, capacitação e resultados de vendas da equipe. Não existe remuneração por recrutar pessoas. Dê feedback individual, proteja dados dos prospects e mantenha regras transparentes.', '[{"question":"A remuneração de liderança se baseia em…","options":["Recrutamento","Número de níveis","Gestão e vendas reais da equipe","Cadastros sem vendas"],"correctIndex":2}]', true),
  ('lgpd-para-parceiros', 'Privacidade e conduta comercial', 'LGPD, consentimento e divulgação da relação comercial.', 'Conformidade', 120, 12, 'Use dados apenas para a finalidade informada, respeite não contato, não compartilhe listas e não copie dados de outros parceiros. Deixe clara sua relação comercial remunerada. Solicitações de privacidade devem ser registradas e encaminhadas.', '[{"question":"Dados de prospects podem ser usados…","options":["Para qualquer finalidade","Somente para a finalidade informada","Para venda a terceiros","Em listas públicas"],"correctIndex":1}]', true);

INSERT INTO public.materials (title, description, type, content, tag, published) VALUES
  ('Mensagem inicial de WhatsApp', 'Modelo curto e personalizável para primeiro contato.', 'script_whatsapp', 'Olá, [nome]. Sou [seu nome], parceiro comercial do ICATRIX. Vi que [observação real sobre o negócio] e acredito que uma demonstração breve pode fazer sentido para [objetivo]. Posso te enviar uma apresentação de um minuto?', 'Prospecção', true),
  ('Modelo de e-mail comercial', 'Estrutura de convite para uma demonstração consultiva.', 'email', 'Assunto: uma ideia para [objetivo do estabelecimento]

Olá, [nome]. Sou [seu nome], parceiro comercial do ICATRIX. Ao conhecer [estabelecimento], notei [contexto]. Gostaria de mostrar como o ICATRIX pode apoiar [resultado], em uma conversa de 20 minutos. Qual período funciona melhor para você?', 'E-mail', true),
  ('Texto para apresentação em redes sociais', 'Apresentação transparente da atuação como parceiro.', 'social', 'Ajudo estabelecimentos a conhecer o ICATRIX com demonstrações e acompanhamento comercial. Sou parceiro independente e posso receber comissão por vendas elegíveis. Fale comigo para entender se a solução combina com seu negócio.', 'Divulgação', true),
  ('Roteiro de diagnóstico', 'Perguntas para conduzir os primeiros minutos da conversa.', 'checklist', '1. Como novos clientes encontram seu negócio hoje?
2. Qual etapa da rotina digital consome mais tempo?
3. O que você gostaria de melhorar nos próximos 90 dias?
4. Quem participa dessa decisão?
5. Qual seria um bom próximo passo?', 'Demonstração', true),
  ('Respostas para objeções frequentes', 'Guia de escuta e respostas sem promessas indevidas.', 'faq', 'Falta de tempo: proponha uma conversa objetiva de 20 minutos.
Preço: retome prioridades, escopo e condições oficiais vigentes.
Preciso pensar: combine data e informação que ajudará na decisão.
Dúvida técnica: registre e consulte o material oficial antes de responder.', 'Objeções', true),
  ('Checklist de fechamento', 'Itens obrigatórios antes da orientação de assinatura.', 'checklist', 'Confirmar decisão do responsável.
Confirmar plano e preço oficiais.
Explicar trial e condições vigentes sem alterações.
Registrar origem e oportunidade no CRM.
Combinar acompanhamento posterior.', 'Fechamento', true),
  ('Guia de conduta e LGPD', 'Limites para uso de dados e relacionamento comercial.', 'guia', 'Use somente dados obtidos de forma legítima. Informe sua relação comercial. Não envie spam. Respeite pedidos de não contato. Não compartilhe dados de prospects. Registre solicitações de acesso ou exclusão.', 'Conformidade', true),
  ('Comparativo de planos', 'Referência inicial de preços oficiais informados pelo programa.', 'comparativo', 'Start: R$ 89,90 mensais.
Profissional: R$ 179,00 mensais.

Confirme sempre as condições atuais nos canais oficiais antes de apresentar uma proposta. Parceiros não podem alterar preços, trial ou condições.', 'Planos', true);
