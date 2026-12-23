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
