CREATE TABLE public.icatrix_billing_refunds (
  refund_id text PRIMARY KEY,
  invoice_id text NOT NULL REFERENCES public.icatrix_billing_payments(invoice_id) ON DELETE RESTRICT,
  charge_id text NOT NULL,
  event_id text NOT NULL,
  gross_amount_cents bigint NOT NULL CHECK (gross_amount_cents > 0),
  net_amount_cents bigint NOT NULL CHECK (net_amount_cents < 0),
  balance_transaction_id text NOT NULL,
  currency text NOT NULL,
  reversed_amount_cents bigint NOT NULL DEFAULT 0 CHECK (reversed_amount_cents >= 0),
  reversed_eligible_amount_cents bigint NOT NULL DEFAULT 0 CHECK (reversed_eligible_amount_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.icatrix_billing_refunds FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.icatrix_billing_refunds TO service_role;
ALTER TABLE public.icatrix_billing_refunds ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.partner_financial_holds (
  event_id text PRIMARY KEY,
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  invoice_id text,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
REVOKE ALL ON public.partner_financial_holds FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.partner_financial_holds TO service_role;
ALTER TABLE public.partner_financial_holds ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.partner_financial_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  refund_id text NOT NULL UNIQUE REFERENCES public.icatrix_billing_refunds(refund_id) ON DELETE RESTRICT,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
REVOKE ALL ON public.partner_financial_debts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.partner_financial_debts TO service_role;
ALTER TABLE public.partner_financial_debts ENABLE ROW LEVEL SECURITY;

CREATE INDEX icatrix_billing_refunds_invoice_idx ON public.icatrix_billing_refunds(invoice_id,created_at);
CREATE INDEX partner_financial_debts_pending_idx ON public.partner_financial_debts(partner_id) WHERE status='pending';
CREATE INDEX partner_financial_holds_pending_idx ON public.partner_financial_holds(partner_id) WHERE status='pending';
CREATE INDEX icatrix_billing_payments_charge_ids_idx ON public.icatrix_billing_payments USING gin(charge_ids);

CREATE OR REPLACE FUNCTION public.block_withdrawal_with_financial_debt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF (TG_OP='INSERT' OR NEW.status='paid') AND (
    EXISTS (SELECT 1 FROM public.partner_financial_debts WHERE partner_id=NEW.partner_id AND status='pending')
    OR EXISTS (SELECT 1 FROM public.partner_financial_holds WHERE partner_id=NEW.partner_id AND status='pending')
  ) THEN
    RAISE EXCEPTION 'Saque bloqueado: existe estorno pendente de conciliação financeira';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.block_withdrawal_with_financial_debt() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS withdrawals_block_financial_debt ON public.withdrawals;
DROP TRIGGER IF EXISTS withdrawals_block_financial_debt_update ON public.withdrawals;
CREATE TRIGGER withdrawals_block_financial_debt
  BEFORE INSERT ON public.withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.block_withdrawal_with_financial_debt();
CREATE TRIGGER withdrawals_block_financial_debt_update
  BEFORE UPDATE OF status ON public.withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.block_withdrawal_with_financial_debt();

CREATE OR REPLACE FUNCTION public.cancel_partner_pending_withdrawals(
  p_partner_id uuid, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_item record;
BEGIN
  FOR v_item IN
    SELECT id,amount_cents FROM public.withdrawals
    WHERE partner_id=p_partner_id AND status IN ('pending','approved')
    FOR UPDATE
  LOOP
    UPDATE public.withdrawals SET status='cancelled',reviewed_at=now(),
      rejection_reason=left(trim(p_reason),500)
      WHERE id=v_item.id;
    DELETE FROM public.withdrawal_items WHERE withdrawal_id=v_item.id;
    INSERT INTO public.financial_ledger(partner_id,withdrawal_id,entry_type,amount_cents,reason)
      VALUES(p_partner_id,v_item.id,'withdrawal_released',v_item.amount_cents,left(trim(p_reason),500));
  END LOOP;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.cancel_partner_pending_withdrawals(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_partner_pending_withdrawals(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.process_icatrix_billing_refund(
  p_event_id text, p_inbox_id uuid, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE
  v_charge jsonb := p_payload->'stripeEventData'->'object';
  v_refund_data jsonb := p_payload->'reconciliation'->'refund';
  v_invoice_id text;
  v_charge_id text;
  v_currency text;
  v_gross bigint;
  v_payload_gross bigint;
  v_payload_currency text;
  v_commission_id uuid;
  v_partner uuid;
  v_original_amount bigint;
  v_original_eligible bigint;
  v_percentage numeric(7,5);
  v_original_status public.commission_status;
  v_prior_gross bigint;
  v_prior_reversed bigint;
  v_prior_eligible bigint;
  v_target_reversed bigint;
  v_target_eligible bigint;
  v_delta bigint;
  v_delta_eligible bigint;
  v_refund jsonb;
  v_refund_id text;
  v_refund_gross bigint;
  v_refund_net bigint;
  v_balance_id text;
  v_cumulative bigint;
  v_withdrawal uuid;
  v_withdrawal_amount bigint;
  v_error text;
  v_event_type text;
BEGIN
  SELECT event_type INTO v_event_type FROM public.icatrix_billing_inbox WHERE id=p_inbox_id;
  IF v_refund_data->>'status' IS DISTINCT FROM 'verified' OR v_refund_data->>'livemode' IS DISTINCT FROM 'true' THEN
    v_invoice_id := CASE WHEN v_event_type='invoice.payment_refunded' THEN v_charge->>'id' ELSE coalesce(v_charge->>'invoice',v_charge->'invoice'->>'id') END;
    v_charge_id := coalesce(v_charge->>'charge',v_charge->>'id');
    IF v_event_type='invoice.payment_refunded' AND EXISTS (
      SELECT 1 FROM public.icatrix_billing_inbox prior
      WHERE prior.event_type='charge.refunded' AND prior.status='processed'
        AND prior.payload->'reconciliation'->'refund'->>'invoiceId'=v_invoice_id
    ) THEN
      UPDATE public.icatrix_billing_inbox SET status='processed',error=NULL,processed_at=now()
        WHERE id=p_inbox_id;
      RETURN jsonb_build_object('status','processed');
    END IF;
    SELECT bp.commission_id,c.partner_id INTO v_commission_id,v_partner
      FROM public.icatrix_billing_payments bp
      JOIN public.commissions c ON c.id=bp.commission_id
      WHERE (v_invoice_id IS NOT NULL AND bp.invoice_id=v_invoice_id)
         OR (v_charge_id IS NOT NULL AND bp.charge_ids @> jsonb_build_array(v_charge_id))
      ORDER BY bp.created_at DESC LIMIT 1
      FOR UPDATE OF c;
    IF v_commission_id IS NOT NULL THEN
      INSERT INTO public.partner_financial_holds(event_id,partner_id,invoice_id,reason)
        VALUES(p_event_id,v_partner,v_invoice_id,'Evento Stripe de reembolso/disputa sem conciliação financeira completa')
        ON CONFLICT(event_id) DO NOTHING;
      PERFORM public.cancel_partner_pending_withdrawals(v_partner,
        'Saque cancelado: reembolso/disputa Stripe aguardando conciliação');
      UPDATE public.commissions SET status='blocked',
        reason='Reembolso Stripe recebido; conciliação proporcional pendente'
        WHERE id=v_commission_id AND status IN ('pending','eligible','approved');
    END IF;
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Reembolso sem conciliação completa; comissão bloqueada e saque reservado cancelado quando identificados'
      WHERE id=p_inbox_id;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  v_invoice_id := v_refund_data->>'invoiceId';
  v_charge_id := v_refund_data->>'chargeId';
  v_payload_currency := upper(coalesce(v_refund_data->>'currency',''));
  v_payload_gross := nullif(v_refund_data->>'originalGrossAmountCents','')::bigint;
  SELECT bp.commission_id,c.partner_id,bp.gross_amount_cents,bp.currency,
         bp.original_commission_amount_cents,bp.original_eligible_amount_cents,
         c.percentage,c.status
    INTO v_commission_id,v_partner,v_gross,v_currency,
         v_original_amount,v_original_eligible,v_percentage,v_original_status
    FROM public.icatrix_billing_payments bp
    JOIN public.commissions c ON c.id=bp.commission_id
    WHERE bp.invoice_id=v_invoice_id
      AND bp.charge_ids @> jsonb_build_array(v_charge_id)
    FOR UPDATE OF bp,c;
  IF v_commission_id IS NULL OR v_original_amount IS NULL OR v_original_eligible IS NULL
     OR v_gross IS NULL OR v_gross<=0 OR v_payload_gross IS DISTINCT FROM v_gross
     OR v_payload_currency IS DISTINCT FROM v_currency
     OR jsonb_typeof(v_refund_data->'refunds') IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_refund_data->'refunds')=0 THEN
    IF v_commission_id IS NULL AND v_invoice_id IS NOT NULL THEN
      SELECT bp.commission_id,c.partner_id INTO v_commission_id,v_partner
        FROM public.icatrix_billing_payments bp JOIN public.commissions c ON c.id=bp.commission_id
        WHERE bp.invoice_id=v_invoice_id FOR UPDATE OF bp,c;
    END IF;
    IF v_commission_id IS NOT NULL THEN
      INSERT INTO public.partner_financial_holds(event_id,partner_id,invoice_id,reason)
        VALUES(p_event_id,v_partner,v_invoice_id,'Reembolso Stripe com divergência de conciliação')
        ON CONFLICT(event_id) DO NOTHING;
      PERFORM public.cancel_partner_pending_withdrawals(v_partner,
        'Saque cancelado: divergência em reembolso Stripe');
      UPDATE public.commissions SET status='blocked',
        reason='Reembolso Stripe com divergência; revisão financeira obrigatória'
        WHERE id=v_commission_id AND status IN ('pending','eligible','approved');
    END IF;
    UPDATE public.icatrix_billing_inbox SET status='needs_review',
      error='Pagamento original ou transações de reembolso não conciliadas; saque bloqueado quando identificado'
      WHERE id=p_inbox_id;
    RETURN jsonb_build_object('status','needs_review');
  END IF;

  FOR v_refund IN SELECT value FROM jsonb_array_elements(coalesce(v_refund_data->'refunds','[]'::jsonb))
  LOOP
    v_refund_id := v_refund->>'id';
    v_refund_gross := nullif(v_refund->>'grossAmountCents','')::bigint;
    v_refund_net := nullif(v_refund->>'netAmountCents','')::bigint;
    v_balance_id := v_refund->>'balanceTransactionId';
    IF v_refund_id IS NULL OR v_refund_id !~ '^re_[A-Za-z0-9]+$'
       OR v_refund_gross IS NULL OR v_refund_gross<=0
       OR v_refund_net IS NULL OR v_refund_net>=0
       OR v_balance_id IS NULL OR v_refund->>'currency' IS DISTINCT FROM lower(v_currency) THEN
      RAISE EXCEPTION 'Refund balance transaction is incomplete';
    END IF;
    IF EXISTS(SELECT 1 FROM public.icatrix_billing_refunds WHERE refund_id=v_refund_id) THEN
      CONTINUE;
    END IF;
    SELECT coalesce(sum(gross_amount_cents),0),
           coalesce(sum(reversed_amount_cents),0),
           coalesce(sum(reversed_eligible_amount_cents),0)
      INTO v_prior_gross,v_prior_reversed,v_prior_eligible
      FROM public.icatrix_billing_refunds WHERE invoice_id=v_invoice_id;
    v_cumulative := v_prior_gross + v_refund_gross;
    IF v_cumulative > v_gross THEN RAISE EXCEPTION 'Cumulative refunds exceed original invoice gross'; END IF;
    v_target_reversed := round(v_original_amount::numeric * v_cumulative / v_gross);
    v_target_eligible := round(v_original_eligible::numeric * v_cumulative / v_gross);
    v_delta := greatest(0,v_target_reversed-v_prior_reversed);
    v_delta_eligible := greatest(0,v_target_eligible-v_prior_eligible);

    INSERT INTO public.icatrix_billing_refunds(
      refund_id,invoice_id,charge_id,event_id,gross_amount_cents,net_amount_cents,
      balance_transaction_id,currency,reversed_amount_cents,reversed_eligible_amount_cents
    ) VALUES (
      v_refund_id,v_invoice_id,v_charge_id,p_event_id,v_refund_gross,v_refund_net,
      v_balance_id,v_currency,v_delta,v_delta_eligible
    );

    IF v_delta > 0 THEN
      INSERT INTO public.commissions(
        partner_id,referred_client_id,external_event_id,original_commission_id,
        amount_cents,eligible_amount_cents,percentage,status,reason
      )
      SELECT v_partner,c.referred_client_id,'icatrix_refund:'||v_refund_id,c.id,
        -v_delta,-v_delta_eligible,v_percentage,'reversed',
        'Reversão proporcional vinculada ao reembolso Stripe '||v_refund_id
      FROM public.commissions c WHERE c.id=v_commission_id
      ON CONFLICT(external_event_id) DO NOTHING;

      INSERT INTO public.financial_ledger(
        partner_id,commission_id,entry_type,amount_cents,reason,external_event_id
      )
      SELECT v_partner,rev.id,'commission_reversal',-v_delta,
        'Reversão proporcional baseada em reembolso Stripe conciliado',p_event_id
      FROM public.commissions rev WHERE rev.external_event_id='icatrix_refund:'||v_refund_id
      ON CONFLICT DO NOTHING;

      IF v_original_status='paid' THEN
        INSERT INTO public.partner_financial_debts(partner_id,refund_id,amount_cents)
        VALUES(v_partner,v_refund_id,v_delta)
        ON CONFLICT(refund_id) DO NOTHING;
      ELSE
        PERFORM public.cancel_partner_pending_withdrawals(v_partner,
          'Saque cancelado após reembolso Stripe conciliado; solicitar novamente após revisão');
        UPDATE public.commissions SET
          amount_cents=greatest(0,v_original_amount-v_target_reversed),
          eligible_amount_cents=greatest(0,v_original_eligible-v_target_eligible),
          status=CASE WHEN v_target_reversed>=v_original_amount THEN 'reversed'::public.commission_status ELSE status END,
          reason='Comissão ajustada por reembolso proporcional conciliado'
          WHERE id=v_commission_id AND status<>'paid';
      END IF;
    END IF;
  END LOOP;

  UPDATE public.partner_financial_holds h SET status='resolved',resolved_at=now()
    WHERE h.invoice_id=v_invoice_id AND h.status='pending'
      AND EXISTS (
        SELECT 1 FROM public.icatrix_billing_inbox risk
        WHERE risk.source_event_id=h.event_id AND risk.event_type='invoice.payment_refunded'
      );

  UPDATE public.icatrix_billing_inbox SET status='processed',error=NULL,processed_at=now()
    WHERE id=p_inbox_id;
  RETURN jsonb_build_object('status','processed');
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
  UPDATE public.icatrix_billing_inbox SET status='failed',error=left(v_error,1000),processed_at=now()
    WHERE id=p_inbox_id;
  RETURN jsonb_build_object('status','failed','message',v_error);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.process_icatrix_billing_refund(text,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_icatrix_billing_refund(text,uuid,jsonb) TO service_role;


CREATE OR REPLACE FUNCTION public.resolve_partner_financial_debt(
  p_refund_id text, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_partner uuid; v_amount bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  IF length(trim(coalesce(p_reason,''))) < 10 OR length(p_reason) > 500 THEN
    RAISE EXCEPTION 'Informe uma justificativa de conciliação';
  END IF;
  UPDATE public.partner_financial_debts
    SET status='resolved',resolved_at=now()
    WHERE refund_id=p_refund_id AND status='pending'
    RETURNING partner_id,amount_cents INTO v_partner,v_amount;
  IF v_partner IS NULL THEN RAISE EXCEPTION 'Débito pendente não encontrado'; END IF;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
    VALUES(auth.uid(),'partner_financial_debt_resolved','partner_financial_debt',p_refund_id,
      jsonb_build_object('amount_cents',v_amount,'reason',left(trim(p_reason),500)));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.resolve_partner_financial_debt(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_partner_financial_debt(text,text) TO authenticated, service_role;


CREATE OR REPLACE FUNCTION public.resolve_partner_financial_hold(
  p_event_id text, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso restrito'; END IF;
  IF length(trim(coalesce(p_reason,''))) < 10 OR length(p_reason) > 500 THEN
    RAISE EXCEPTION 'Informe uma justificativa de conciliação';
  END IF;
  UPDATE public.partner_financial_holds SET status='resolved',resolved_at=now()
    WHERE event_id=p_event_id AND status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Bloqueio financeiro pendente não encontrado'; END IF;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
    VALUES(auth.uid(),'partner_financial_hold_resolved','partner_financial_hold',p_event_id,
      jsonb_build_object('reason',left(trim(p_reason),500)));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.resolve_partner_financial_hold(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_partner_financial_hold(text,text) TO authenticated, service_role;
