-- Grant the platform superadmin role only to the ICATRIX PARTNERS owner account.
-- This migration is idempotent and intentionally scoped to one exact email.
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT id
    INTO v_user_id
  FROM public.profiles
  WHERE lower(email) = lower('digitallinecomercial@gmail.com');

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Perfil digitallinecomercial@gmail.com não encontrado; nenhuma conta foi alterada';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'superadmin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.profiles
  SET
    status = 'approved',
    approved_at = coalesce(approved_at, now()),
    rejection_reason = NULL
  WHERE id = v_user_id;
END;
$$;
