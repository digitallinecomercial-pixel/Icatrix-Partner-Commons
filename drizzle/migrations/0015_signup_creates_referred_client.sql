CREATE OR REPLACE FUNCTION public.process_icatrix_signup_event(p_event_id text, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inbox_id uuid;
  v_partner_id uuid;
  v_opportunity_id uuid;
  v_code text := upper(trim(coalesce(p_payload->>'referralCode','')));
  v_business text := left(trim(coalesce(p_payload->>'businessName','')), 160);
  v_contact text := left(trim(coalesce(p_payload->>'contactName','')), 160);
  v_email text := nullif(lower(trim(coalesce(p_payload->>'email',''))), '');
  v_segment text := left(trim(coalesce(p_payload->>'segment','')), 80);
  v_business_id text := nullif(left(trim(coalesce(p_payload->>'businessId','')), 120), '');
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
  ON CONFLICT (partner_id, (lower(establishment)), (lower(coalesce(city, '')))) DO NOTHING
  RETURNING id INTO v_opportunity_id;

  IF v_opportunity_id IS NULL THEN
    SELECT id INTO v_opportunity_id
      FROM public.opportunities
     WHERE partner_id = v_partner_id
       AND lower(establishment) = lower(v_business)
       AND lower(coalesce(city, '')) = ''
     ORDER BY created_at, id
     LIMIT 1;
  END IF;

  IF v_email IS NOT NULL THEN
    INSERT INTO public.referred_clients (
      partner_id, opportunity_id, business_name, contact_name, email,
      attribution_status, attribution_source, metadata
    ) VALUES (
      v_partner_id,
      v_opportunity_id,
      v_business,
      nullif(v_contact,''),
      v_email,
      'active',
      'icatrix_signup',
      jsonb_strip_nulls(jsonb_build_object(
        'source_event_id', p_event_id,
        'business_id', v_business_id,
        'segment', nullif(v_segment,'')
      ))
    )
    ON CONFLICT ((lower(email))) WHERE email IS NOT NULL DO NOTHING;
  END IF;

  UPDATE public.icatrix_signup_inbox
     SET status='processed', processed_at=now(), error=NULL
   WHERE id=v_inbox_id;
  RETURN jsonb_build_object('status','processed');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.process_icatrix_signup_event(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_icatrix_signup_event(text,jsonb) TO service_role;

INSERT INTO public.referred_clients (
  partner_id, opportunity_id, business_name, contact_name, email,
  attribution_status, attribution_source, first_referred_at, metadata
)
SELECT
  o.partner_id,
  o.id,
  o.establishment,
  o.responsible_name,
  lower(trim(o.email)),
  'active',
  'icatrix_signup',
  o.created_at,
  jsonb_strip_nulls(jsonb_build_object(
    'backfilled_from_opportunity', true,
    'segment', o.segment
  ))
FROM public.opportunities o
JOIN public.profiles p ON p.id = o.partner_id AND p.status = 'approved'
WHERE o.source = 'icatrix_signup'
  AND o.email IS NOT NULL
  AND trim(o.email) <> ''
ON CONFLICT ((lower(email))) WHERE email IS NOT NULL DO NOTHING;