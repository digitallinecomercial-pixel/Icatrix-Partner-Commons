CREATE OR REPLACE FUNCTION public.register_referred_lead(p_code text, p_business text, p_contact text, p_email text, p_phone text, p_referral_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_partner uuid; v_client uuid; v_existing uuid; v_days integer;
BEGIN
  IF length(trim(p_business)) < 2 OR length(p_business) > 160 OR length(trim(p_contact)) < 2 OR length(p_contact) > 160 OR length(trim(p_email)) > 255 OR position('@' in p_email) < 2 THEN RAISE EXCEPTION 'Revise os dados informados'; END IF;
  SELECT id INTO v_partner FROM public.profiles WHERE referral_code = upper(trim(p_code)) AND status = 'approved';
  IF v_partner IS NULL THEN RAISE EXCEPTION 'Link de indicação inválido ou inativo'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_partner AND lower(email) = lower(trim(p_email))) OR auth.uid() = v_partner THEN RAISE EXCEPTION 'Autorreferência não permitida'; END IF;
  SELECT coalesce((value->>'attribution_days')::integer, 60) INTO v_days FROM public.program_settings WHERE key = 'program';
  v_days := coalesce(v_days, 60);
  IF p_referral_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.referrals WHERE id = p_referral_id AND partner_id = v_partner AND clicked_at >= now() - make_interval(days => v_days)) THEN RAISE EXCEPTION 'Indicação inválida ou expirada'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(lower(trim(p_email)), 0));
  SELECT id INTO v_existing FROM public.referred_clients WHERE lower(email) = lower(trim(p_email)) ORDER BY created_at, id LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
  INSERT INTO public.referred_clients (partner_id, referral_id, business_name, contact_name, email, phone, attribution_source, metadata)
  VALUES (v_partner, p_referral_id, left(trim(p_business), 160), left(trim(p_contact), 160), lower(trim(p_email)), nullif(left(trim(coalesce(p_phone, '')), 40), ''), 'referral_link', jsonb_build_object('commercial_contact_requested', true, 'contact_requested_at', now())) RETURNING id INTO v_client;
  UPDATE public.referrals SET converted_at = now() WHERE id = p_referral_id AND partner_id = v_partner;
  RETURN v_client;
END;
$$;