-- Enforce the ICATRIX no-contact promise for every write path, including direct API inserts.
-- Existing partner records and financial history are preserved.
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
    IF TG_OP = 'DELETE' THEN
      IF OLD.source = 'icatrix_signup' THEN
        RAISE EXCEPTION 'Cadastro originado no ICATRIX deve ser preservado no CRM';
      END IF;
      RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.source = 'icatrix_signup'
       AND NEW.source IS DISTINCT FROM OLD.source THEN
      RAISE EXCEPTION 'A origem de um cadastro do ICATRIX não pode ser alterada';
    END IF;

    -- A signup received from ICATRIX has no marketing consent attached to this
    -- event contract. Force the safe state on INSERT and on any later UPDATE.
    IF NEW.source = 'icatrix_signup' THEN
      NEW.do_not_contact := true;
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.source = 'icatrix_signup'
       AND NEW.do_not_contact IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Cadastro originado no ICATRIX não pode ser liberado para contato sem consentimento';
    END IF;

    RETURN NEW;
  END IF;

  SELECT o.do_not_contact
    INTO v_do_not_contact
    FROM public.opportunities o
   WHERE o.id = NEW.opportunity_id
     AND o.partner_id = NEW.partner_id
   FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oportunidade não encontrada para esta atividade';
  END IF;

  IF v_do_not_contact IS TRUE AND NEW.type <> 'observacao' THEN
    RAISE EXCEPTION 'Este cadastro não autorizou contato comercial; somente observações internas são permitidas';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_icatrix_signup_no_contact ON public.opportunities;
CREATE TRIGGER protect_icatrix_signup_no_contact
BEFORE INSERT OR UPDATE OR DELETE ON public.opportunities
FOR EACH ROW EXECUTE FUNCTION public.guard_icatrix_signup_contact_restrictions();

DROP TRIGGER IF EXISTS block_contact_activity_without_consent ON public.activities;
CREATE TRIGGER block_contact_activity_without_consent
BEFORE INSERT OR UPDATE ON public.activities
FOR EACH ROW EXECUTE FUNCTION public.guard_icatrix_signup_contact_restrictions();

REVOKE ALL ON FUNCTION public.guard_icatrix_signup_contact_restrictions() FROM PUBLIC, anon, authenticated;
