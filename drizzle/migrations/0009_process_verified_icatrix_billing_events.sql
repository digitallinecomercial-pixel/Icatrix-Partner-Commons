-- Process an ICATRIX-signed invoice event only when Stripe net proceeds and exact
-- referral identity have been independently reconciled by the main billing service.
CREATE TABLE IF NOT EXISTS public.icatrix_billing_payments (
  invoice_id text PRIMARY KEY,
  charge_ids jsonb NOT NULL,
  balance_transaction_ids jsonb NOT NULL,
  gross_amount_cents bigint NOT NULL CHECK (gross_amount_cents > 0),
  net_received_cents bigint NOT NULL CHECK (net_received_cents > 0),
  stripe_fees_cents bigint NOT NULL CHECK (stripe_fees_cents >= 0),
  tax_cents bigint NOT NULL CHECK (tax_cents >= 0),
  eligible_amount_cents bigint NOT NULL CHECK (eligible_amount_cents > 0),
  currency text NOT NULL,
  commission_id uuid NOT NULL REFERENCES public.commissions(id) ON DELETE RESTRICT,
  original_commission_amount_cents bigint,
  original_eligible_amount_cents bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.icatrix_billing_payments FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.icatrix_billing_payments TO service_role;
ALTER TABLE public.icatrix_billing_payments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.process_icatrix_billing_refund(
  p_event_id text, p_inbox_id uuid, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  UPDATE public.icatrix_billing_inbox SET status='needs_review',
    error='Processador de reembolso proporcional ainda não instalado'
    WHERE id=p_inbox_id;
  RETURN jsonb_build_object('status','needs_review');
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.process_icatrix_billing_refund(text,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_icatrix_billing_refund(text,uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.process_icatrix_billing_event(
  p_event_id text, p_event_type text, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inbox uuid;
  v_existing_status text;
  v_stripe jsonb;
  v_invoice jsonb;
  v_reconciliation jsonb;
  v_financial jsonb;
  v_email text;
  v_code text;
  v_customer text;
  v_subscription_external text;
  v_currency text;
  v_gross bigint;
  v_net bigint;
  v_fees bigint;
  v_tax bigint;
  v_eligible bigint;
  v_partner uuid;
  v_client uuid;
  v_existing_customer text;
  v_subscription uuid;
  v_subscription_client uuid;
  v_subscription_customer text;
  v_rule uuid;
  v_rate numeric(7,5);
  v_amount bigint;
  v_commission uuid;
  v_commission_key text;
  v_count integer;
  v_error text;
  v_refund_object jsonb;
  v_invoice_id text;
  v_charge_id text;
  v_original_commission uuid;
  v_refund_partner uuid;
  v_withdrawal uuid;
  v_withdrawal_amount bigint;
  v_pending_withdrawal record;
BEGIN
  IF length(trim(coalesce(p_event_id,''))) < 3 OR length(p_event_id) > 255
     OR p_event_type NOT IN ('invoice.paid','invoice.payment_refunded','charge.refunded','charge.dispute.created','charge.dispute.closed')
     OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Invalid ICATRIX billing event';
  END IF;

  INSERT INTO public.icatrix_billing_inbox(source_event_id,event_type,payload)
  VALUES (p_event_id,p_event_type,p_payload)
  ON CONFLICT (source_event_id) DO NOTHING
  RETURNING id INTO v_inbox;
  IF v_inbox IS NULL THEN
    SELECT id,status INTO v_inbox,v_existing_status
      FROM public.icatrix_billing_inbox WHERE source_event_id=p_event_id FOR UPDATE;
    IF v_existing_status IN ('processed','needs_review') THEN
      RETURN jsonb_build_object('status','duplicate');
    END IF;
    UPDATE public.icatrix_billing_inbox SET event_type=p_event_type,payload=p_payload,
      status='received',error=NULL,processed_at=NULL WHERE id=v_inbox;
  END IF;

  IF p_event_type IN ('charge.refunded','invoice.payment_refunded','charge.dispute.created','charge.dispute.closed') THEN
    RETURN public.process_icatrix_billing_refund(p_event_id,v_inbox,p_payload);
  END IF;

  IF p_event_type <> 'invoice.paid' THEN
    v_refund_object := p_payload->'stripeEventData'->'object';
    IF p_event_type='invoice.payment_refunded' THEN
      v_invoice_id := v_refund_object->>'id';
    ELSE
      v_invoice_id := coalesce(v_refund_object->>'invoice', v_refund_object->'invoice'->>'id');
      v_charge_id := coalesce(v_refund_object->>'charge', v_refund_object->>'id');
    END IF;
    SELECT bp.commission_id, c.partner_id INTO v_original_commission, v_refund_partner
      FROM public.icatrix_billing_payments bp
      JOIN public.commissions c ON c.id=bp.commission_id
      WHERE (v_invoice_id IS NOT NULL AND bp.invoice_id=v_invoice_id)
         OR (v_charge_id IS NOT NULL AND EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(bp.charge_ids) AS charge_id
           WHERE charge_id=v_charge_id
         ))
      ORDER BY bp.created_at DESC LIMIT 1
      FOR UPDATE OF c;
    IF v_original_commission IS NOT NULL THEN
      SELECT w.id, w.amount_cents INTO v_withdrawal, v_withdrawal_amount
        FROM public.withdrawal_items wi
        JOIN public.withdrawals w ON w.id=wi.withdrawal_id
        WHERE wi.commission_id=v_original_commission
          AND w.status IN ('pending','approved')
        FOR UPDATE OF w;
      IF v_withdrawal IS NOT NULL THEN
        UPDATE public.withdrawals SET status='cancelled', reviewed_at=now(),
          rejection_reason='Saque cancelado automaticamente: reembolso/disputa Stripe aguardando conciliação'
          WHERE id=v_withdrawal;
        DELETE FROM public.withdrawal_items WHERE withdrawal_id=v_withdrawal;
        INSERT INTO public.financial_ledger(
          partner_id,withdrawal_id,entry_type,amount_cents,reason
        ) VALUES (
          v_refund_partner,v_withdrawal,'withdrawal_released',v_withdrawal_amount,
          'Reserva liberada após evento Stripe de reembolso/disputa pendente de conciliação'
        );
      END IF;
      UPDATE public.commissions SET status='blocked',
        reason='Reembolso/disputa Stripe recebido; reversão proporcional em conciliação'
        WHERE id=v_original_commission AND status IN ('pending','eligible','approved');
    END IF;
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Reembolso ou disputa recebido; comissão e saque pendente bloqueados quando identificados. Reversão proporcional requer conciliação.'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  v_stripe := p_payload->'stripeEventData';
  v_invoice := v_stripe->'object';
  v_reconciliation := p_payload->'reconciliation';
  v_financial := v_reconciliation->'financial';
  v_email := lower(trim(coalesce(v_reconciliation->>'customerEmail','')));
  v_code := upper(trim(coalesce(v_reconciliation->>'partnerReferralCode','')));
  v_customer := coalesce(v_reconciliation->>'customerId', v_invoice->>'customer');
  v_subscription_external := coalesce(v_reconciliation->>'subscriptionId', v_invoice->>'subscription');
  v_currency := upper(coalesce(v_financial->>'currency',''));
  v_gross := nullif(v_financial->>'grossAmountCents','')::bigint;
  v_net := nullif(v_financial->>'netReceivedCents','')::bigint;
  v_fees := nullif(v_financial->>'stripeFeesCents','')::bigint;
  v_tax := nullif(v_financial->>'taxCents','')::bigint;
  v_eligible := nullif(v_financial->>'eligibleAmountCents','')::bigint;

  IF v_invoice->>'id' IS NULL OR v_invoice->>'status' IS DISTINCT FROM 'paid'
     OR coalesce(v_invoice->>'paid_out_of_band','false') = 'true'
     OR v_financial->>'status' IS DISTINCT FROM 'verified'
     OR v_financial->>'livemode' IS DISTINCT FROM 'true'
     OR v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     OR v_code !~ '^ICX-[A-Z0-9]{8}$'
     OR v_customer IS NULL OR v_customer !~ '^cus_[A-Za-z0-9]+$'
     OR v_subscription_external IS NULL OR v_subscription_external !~ '^sub_[A-Za-z0-9]+$'
     OR v_currency <> 'BRL'
     OR v_gross IS NULL OR v_gross <= 0 OR v_gross IS DISTINCT FROM nullif(v_invoice->>'amount_paid','')::bigint
     OR jsonb_typeof(v_financial->'chargeIds') IS DISTINCT FROM 'array'
     OR jsonb_typeof(v_financial->'balanceTransactionIds') IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_financial->'chargeIds')=0
     OR jsonb_array_length(v_financial->'balanceTransactionIds')=0
     OR v_net IS NULL OR v_net <= 0 OR v_net > v_gross OR v_fees IS NULL OR v_fees < 0 OR v_gross-v_fees<>v_net OR v_tax IS NULL OR v_tax < 0
     OR v_eligible IS NULL OR v_eligible <= 0 OR v_eligible <> v_net - v_tax
     OR v_invoice->>'currency' IS DISTINCT FROM lower(v_currency)
     OR v_invoice->>'customer' IS DISTINCT FROM v_customer
     OR (v_invoice->>'subscription' IS NOT NULL AND v_invoice->>'subscription' IS DISTINCT FROM v_subscription_external) THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Identidade ou conciliação líquida incompleta; nenhuma comissão foi gerada'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  SELECT count(*) INTO v_count
  FROM public.referred_clients rc
  JOIN public.profiles p ON p.id=rc.partner_id
  WHERE lower(trim(rc.email))=v_email
    AND p.referral_code=v_code
    AND p.status='approved';
  IF v_count <> 1 THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Não existe correspondência única entre código de indicação, e-mail e parceiro aprovado'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  SELECT rc.id, rc.partner_id, rc.external_customer_id
    INTO v_client, v_partner, v_existing_customer
  FROM public.referred_clients rc
  JOIN public.profiles p ON p.id=rc.partner_id
  WHERE lower(trim(rc.email))=v_email
    AND p.referral_code=v_code
    AND p.status='approved'
  FOR UPDATE OF rc;

  IF (v_existing_customer IS NOT NULL AND v_existing_customer<>v_customer) OR EXISTS (SELECT 1 FROM public.referred_clients other
             WHERE other.external_customer_id=v_customer AND other.id<>v_client) THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Customer Stripe já está vinculado a outro lead'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  -- Stripe may deliver a refund or dispute event before invoice.paid. Never
  -- create a commission when a risk event for the same invoice/charge is already known.
  IF EXISTS (
    SELECT 1 FROM public.icatrix_billing_inbox risk
    WHERE risk.event_type IN ('charge.refunded','invoice.payment_refunded','charge.dispute.created','charge.dispute.closed')
      AND (
        risk.payload->'stripeEventData'->'object'->>'id'=ANY(
          ARRAY(SELECT jsonb_array_elements_text(v_financial->'chargeIds'))
        )
        OR risk.payload->'stripeEventData'->'object'->>'charge'=ANY(
          ARRAY(SELECT jsonb_array_elements_text(v_financial->'chargeIds'))
        )
        OR (risk.event_type='invoice.payment_refunded'
            AND risk.payload->'stripeEventData'->'object'->>'id'=v_invoice->>'id')
      )
  ) THEN
    INSERT INTO public.partner_financial_holds(event_id,partner_id,invoice_id,reason)
    SELECT risk.source_event_id,v_partner,v_invoice->>'id',
      'Evento de reembolso/disputa chegou antes do pagamento; revisão financeira obrigatória'
    FROM public.icatrix_billing_inbox risk
    WHERE risk.event_type IN ('charge.refunded','invoice.payment_refunded','charge.dispute.created','charge.dispute.closed')
      AND (
        risk.payload->'stripeEventData'->'object'->>'id'=ANY(
          ARRAY(SELECT jsonb_array_elements_text(v_financial->'chargeIds'))
        )
        OR risk.payload->'stripeEventData'->'object'->>'charge'=ANY(
          ARRAY(SELECT jsonb_array_elements_text(v_financial->'chargeIds'))
        )
        OR (risk.event_type='invoice.payment_refunded'
            AND risk.payload->'stripeEventData'->'object'->>'id'=v_invoice->>'id')
      )
    ON CONFLICT(event_id) DO NOTHING;
    FOR v_pending_withdrawal IN
      SELECT id,amount_cents FROM public.withdrawals
      WHERE partner_id=v_partner AND status IN ('pending','approved')
      FOR UPDATE
    LOOP
      UPDATE public.withdrawals SET status='cancelled',reviewed_at=now(),
        rejection_reason='Saque cancelado: evento de reembolso/disputa anterior ao pagamento'
        WHERE id=v_pending_withdrawal.id;
      DELETE FROM public.withdrawal_items WHERE withdrawal_id=v_pending_withdrawal.id;
      INSERT INTO public.financial_ledger(partner_id,withdrawal_id,entry_type,amount_cents,reason)
        VALUES(v_partner,v_pending_withdrawal.id,'withdrawal_released',v_pending_withdrawal.amount_cents,
          'Reserva liberada após evento de reembolso/disputa anterior ao pagamento');
    END LOOP;
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Evento de reembolso/disputa anterior ao pagamento; comissão não gerada'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  SELECT id, referred_client_id, external_customer_id INTO v_subscription, v_subscription_client, v_subscription_customer
    FROM public.subscriptions
    WHERE external_subscription_id=v_subscription_external
    FOR UPDATE;
  IF v_subscription IS NOT NULL AND (v_subscription_client IS DISTINCT FROM v_client OR v_subscription_customer IS DISTINCT FROM v_customer) THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Assinatura Stripe já vinculada a outro cliente ou customer'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  UPDATE public.referred_clients SET external_customer_id=v_customer, updated_at=now()
    WHERE id=v_client AND (external_customer_id IS NULL OR external_customer_id=v_customer);

  IF v_subscription IS NULL THEN
    INSERT INTO public.subscriptions(
      referred_client_id,external_subscription_id,external_customer_id,status,
      started_at,metadata
    ) VALUES (
      v_client,
      v_subscription_external,v_customer,'active',now(),
      jsonb_build_object('source','icatrix_authenticated_bridge','invoice_id',v_invoice->>'id')
    )
    RETURNING id INTO v_subscription;
  ELSE
    UPDATE public.subscriptions SET status='active',external_customer_id=v_customer,updated_at=now()
      WHERE id=v_subscription;
  END IF;

  SELECT cr.id, cr.percentage INTO v_rule, v_rate
  FROM public.commission_rules cr
  JOIN public.profiles p ON p.id=v_partner
  WHERE cr.active AND cr.category='parceiro_comercial'
    AND (cr.region='*' OR cr.region=p.country)
    AND cr.starts_at<=now() AND (cr.ends_at IS NULL OR cr.ends_at>now())
  ORDER BY cr.priority DESC, cr.created_at DESC LIMIT 1;
  IF v_rule IS NULL OR v_rate IS NULL OR v_rate<=0 OR v_rate>1 THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Regra de comissão vigente não encontrada'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  v_amount := round(v_eligible * v_rate);
  IF v_amount <= 0 THEN
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Comissão calculada não é positiva'
      WHERE id=v_inbox;
    RETURN jsonb_build_object('status','needs_review');
  END IF;
  v_commission_key := 'icatrix_invoice:' || (v_invoice->>'id');
  INSERT INTO public.commissions(
    partner_id,subscription_id,referred_client_id,external_event_id,rule_id,
    amount_cents,eligible_amount_cents,percentage,status,reason
  ) VALUES (
    v_partner,v_subscription,
    v_client,
    v_commission_key,v_rule,v_amount,v_eligible,v_rate,'pending',
    '30% sobre recebimento líquido Stripe após taxas e tributos; aguardando elegibilidade'
  )
  ON CONFLICT(external_event_id) DO NOTHING
  RETURNING id INTO v_commission;

  IF v_commission IS NULL THEN
    SELECT id,amount_cents,eligible_amount_cents INTO v_commission,v_amount,v_eligible FROM public.commissions WHERE external_event_id=v_commission_key;
  ELSE
    INSERT INTO public.financial_ledger(
      partner_id,commission_id,entry_type,amount_cents,reason,external_event_id
    ) VALUES (
      v_partner,v_commission,'commission_earned',v_amount,
      'Comissão calculada sobre valor líquido conciliado pela Stripe',p_event_id
    );
  END IF;

  INSERT INTO public.icatrix_billing_payments(
    invoice_id,charge_ids,balance_transaction_ids,gross_amount_cents,net_received_cents,stripe_fees_cents,
    tax_cents,eligible_amount_cents,currency,commission_id,
    original_commission_amount_cents,original_eligible_amount_cents
  ) VALUES (
    v_invoice->>'id',v_financial->'chargeIds',v_financial->'balanceTransactionIds',
    v_gross,v_net,v_fees,v_tax,v_eligible,v_currency,v_commission,v_amount,v_eligible
  ) ON CONFLICT(invoice_id) DO NOTHING;

  UPDATE public.icatrix_billing_inbox SET status='processed',error=NULL,processed_at=now()
    WHERE id=v_inbox;
  RETURN jsonb_build_object('status','processed','commission_created',v_commission IS NOT NULL);
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
  IF v_inbox IS NOT NULL THEN
    UPDATE public.icatrix_billing_inbox SET status='failed',error=left(v_error,1000),processed_at=now()
      WHERE id=v_inbox;
  END IF;
  RETURN jsonb_build_object('status','failed','message',v_error);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.process_icatrix_billing_event(text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_icatrix_billing_event(text,text,jsonb) TO service_role;
