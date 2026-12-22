-- The legacy processor derives commission from gross invoice amounts. Keep Stripe's
-- public webhook idempotent, but route it to a review inbox until net proceeds are verified.
CREATE OR REPLACE FUNCTION public.record_partner_stripe_event(
  p_event_id text, p_event_type text, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF length(trim(coalesce(p_event_id,''))) < 3 OR length(p_event_id) > 255
     OR length(trim(coalesce(p_event_type,''))) < 3 OR length(p_event_type) > 120
     OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Invalid Stripe event';
  END IF;
  INSERT INTO public.webhook_events(event_id,event_type,payload,status,error,processed_at)
  VALUES (p_event_id,p_event_type,p_payload,'needs_review',
    'Aguardando evento autenticado do ICATRIX com conciliação de valores líquidos',now())
  ON CONFLICT(event_id) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN jsonb_build_object('status','duplicate'); END IF;
  RETURN jsonb_build_object('status','needs_review');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_partner_stripe_event(text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_partner_stripe_event(text,text,jsonb) TO service_role;
