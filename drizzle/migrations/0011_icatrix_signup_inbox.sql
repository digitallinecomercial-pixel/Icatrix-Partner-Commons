-- This migration is applied to the dedicated ICATRIX PARTNERS database only.
-- Secure, idempotent intake for completed ICATRIX referred signups.
CREATE TABLE IF NOT EXISTS public.icatrix_signup_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_event_id text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','processed','needs_review')),
  error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
ALTER TABLE public.icatrix_signup_inbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.icatrix_signup_inbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.icatrix_signup_inbox TO service_role;
CREATE INDEX IF NOT EXISTS icatrix_signup_inbox_status_idx ON public.icatrix_signup_inbox(status, received_at);

CREATE OR REPLACE FUNCTION public.process_icatrix_signup_event(p_event_id text, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inbox_id uuid;
  v_partner_id uuid;
  v_code text := upper(trim(coalesce(p_payload->>'referralCode','')));
  v_business text := left(trim(coalesce(p_payload->>'businessName','')), 160);
  v_contact text := left(trim(coalesce(p_payload->>'contactName','')), 160);
  v_email text := nullif(lower(trim(coalesce(p_payload->>'email',''))), '');
  v_segment text := left(trim(coalesce(p_payload->>'segment','')), 80);
BEGIN
  IF length(trim(coalesce(p_event_id,''))) < 3 OR length(p_event_id) > 255
     OR jsonb_typeof(p_payload) <> 'object'
     OR v_code !~ '^ICX-[A-Z0-9]{8}$'
     OR length(v_business) < 2 THEN
    RAISE EXCEPTION 'Invalid ICATRIX signup event';
  END IF;

  INSERT INTO public.icatrix_signup_inbox(source_event_id,payload)
  VALUES (p_event_id,p_payload)
  ON CONFLICT (source_event_id) DO NOTHING
  RETURNING id INTO v_inbox_id;

  IF v_inbox_id IS NULL THEN
    RETURN jsonb_build_object('status','duplicate');
  END IF;

  SELECT id INTO v_partner_id
    FROM public.profiles
   WHERE referral_code = v_code
     AND status = 'approved'
   LIMIT 1;

  IF v_partner_id IS NULL THEN
    UPDATE public.icatrix_signup_inbox
       SET status='needs_review', error='Código de parceiro não encontrado'
     WHERE id=v_inbox_id;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  INSERT INTO public.opportunities (
    partner_id, establishment, responsible_name, email, segment, source, status,
    do_not_contact, notes
  ) VALUES (
    v_partner_id, v_business, nullif(v_contact,''), v_email, nullif(v_segment,''),
    'icatrix_signup', 'novo_prospect', true,
    'Cadastro concluído no ICATRIX com indicação de parceiro. Contato comercial somente conforme consentimento.'
  )
  ON CONFLICT (partner_id, (lower(establishment)), (lower(coalesce(city, '')))) DO NOTHING;

  UPDATE public.icatrix_signup_inbox
     SET status='processed', processed_at=now(), error=NULL
   WHERE id=v_inbox_id;
  RETURN jsonb_build_object('status','processed');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.process_icatrix_signup_event(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_icatrix_signup_event(text,jsonb) TO service_role;

-- Keep the no-contact promise enforced by PostgreSQL, not only by the UI.
CREATE OR REPLACE FUNCTION public.guard_icatrix_signup_contact_restrictions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_do_not_contact boolean;
BEGIN
  IF TG_TABLE_NAME = 'opportunities' THEN
    IF TG_OP = 'DELETE' AND OLD.source = 'icatrix_signup' THEN
      RAISE EXCEPTION 'Cadastro originado no ICATRIX deve ser preservado no CRM';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.source = 'icatrix_signup'
       AND (NEW.source IS DISTINCT FROM OLD.source OR NEW.do_not_contact IS DISTINCT FROM true) THEN
      RAISE EXCEPTION 'Cadastro originado no ICATRIX não pode ser liberado para contato sem consentimento';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  SELECT do_not_contact INTO v_do_not_contact
    FROM public.opportunities
   WHERE id = NEW.opportunity_id
     AND partner_id = NEW.partner_id;

  IF v_do_not_contact IS TRUE AND NEW.type <> 'observacao' THEN
    RAISE EXCEPTION 'Este cadastro não autorizou contato comercial; somente observações internas são permitidas';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_icatrix_signup_no_contact ON public.opportunities;
CREATE TRIGGER protect_icatrix_signup_no_contact
BEFORE UPDATE OR DELETE ON public.opportunities
FOR EACH ROW EXECUTE FUNCTION public.guard_icatrix_signup_contact_restrictions();

DROP TRIGGER IF EXISTS block_contact_activity_without_consent ON public.activities;
CREATE TRIGGER block_contact_activity_without_consent
BEFORE INSERT OR UPDATE ON public.activities
FOR EACH ROW EXECUTE FUNCTION public.guard_icatrix_signup_contact_restrictions();

REVOKE ALL ON FUNCTION public.guard_icatrix_signup_contact_restrictions() FROM PUBLIC, anon, authenticated;
