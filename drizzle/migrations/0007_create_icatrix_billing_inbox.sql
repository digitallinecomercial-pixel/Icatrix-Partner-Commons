-- Authenticated inbox for events originating from the ICATRIX billing service.
-- This is deliberately separate from Stripe's public webhook and does not create commissions.
CREATE TABLE IF NOT EXISTS public.icatrix_billing_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received','needs_review','processed','failed')),
  error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
REVOKE ALL ON public.icatrix_billing_inbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.icatrix_billing_inbox TO service_role;
ALTER TABLE public.icatrix_billing_inbox ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS icatrix_billing_inbox_status_idx
  ON public.icatrix_billing_inbox(status, received_at);

CREATE OR REPLACE FUNCTION public.accept_icatrix_billing_event(
  p_event_id text, p_event_type text, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF length(trim(coalesce(p_event_id,''))) < 3 OR length(p_event_id) > 255
     OR length(trim(coalesce(p_event_type,''))) < 3 OR length(p_event_type) > 120
     OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Invalid ICATRIX billing event';
  END IF;
  INSERT INTO public.icatrix_billing_inbox(source_event_id,event_type,payload)
  VALUES (p_event_id,p_event_type,p_payload)
  ON CONFLICT (source_event_id) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('status','duplicate');
  END IF;
  -- Until exact Stripe net proceeds, tax and referral reconciliation are supplied,
  -- preserve the event for review rather than generating an estimated commission.
  UPDATE public.icatrix_billing_inbox
    SET status='needs_review',
        error='Aguardando conciliação de pagamento líquido, tributos e atribuição do parceiro'
    WHERE id=v_id;
  RETURN jsonb_build_object('status','needs_review','inbox_id',v_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_icatrix_billing_event(text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_icatrix_billing_event(text,text,jsonb) TO service_role;
