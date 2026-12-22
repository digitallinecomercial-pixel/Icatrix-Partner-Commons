-- Automatically surface public referral submissions in the partner CRM.
-- This runs only after a new referred_clients row is created. Existing attribution
-- ownership is never reassigned and existing opportunities are not overwritten.
CREATE OR REPLACE FUNCTION public.create_opportunity_for_referred_client()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opportunity_id uuid;
BEGIN
  INSERT INTO public.opportunities (
    partner_id,
    establishment,
    responsible_name,
    phone,
    email,
    source,
    status,
    do_not_contact,
    notes
  )
  VALUES (
    NEW.partner_id,
    left(trim(NEW.business_name), 160),
    nullif(left(trim(coalesce(NEW.contact_name, '')), 160), ''),
    nullif(left(trim(coalesce(NEW.phone, '')), 40), ''),
    nullif(lower(trim(coalesce(NEW.email, ''))), ''),
    'indicacao_link',
    'novo_prospect',
    false,
    'Contato comercial solicitado pelo formulário público de indicação.'
  )
  ON CONFLICT (partner_id, (lower(establishment)), (lower(coalesce(city, ''))))
  DO NOTHING;

  SELECT id
    INTO v_opportunity_id
    FROM public.opportunities
   WHERE partner_id = NEW.partner_id
     AND lower(establishment) = lower(trim(NEW.business_name))
     AND lower(coalesce(city, '')) = ''
   ORDER BY created_at, id
   LIMIT 1;

  IF v_opportunity_id IS NOT NULL THEN
    UPDATE public.referred_clients
       SET opportunity_id = v_opportunity_id,
           updated_at = now()
     WHERE id = NEW.id
       AND opportunity_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.create_opportunity_for_referred_client() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS referred_clients_create_crm_opportunity ON public.referred_clients;
CREATE TRIGGER referred_clients_create_crm_opportunity
AFTER INSERT ON public.referred_clients
FOR EACH ROW
EXECUTE FUNCTION public.create_opportunity_for_referred_client();

COMMENT ON FUNCTION public.create_opportunity_for_referred_client() IS
  'Creates or links a CRM opportunity when a new public referral lead is submitted. Preserves first-touch partner attribution.';
