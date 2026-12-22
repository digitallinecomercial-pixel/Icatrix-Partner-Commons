-- Harden administrative role changes and keep training answer keys server-side.
-- This migration is intentionally committed but must be applied by the Lovable Cloud migration workflow.

CREATE OR REPLACE FUNCTION public.guard_last_superadmin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'superadmin'::public.app_role THEN
      PERFORM pg_advisory_xact_lock(hashtext('icatrix-partners-superadmin-guard'));
      SELECT count(*) INTO v_remaining FROM public.user_roles
      WHERE role = 'superadmin'::public.app_role AND user_id <> OLD.user_id;
      IF v_remaining = 0 THEN
        RAISE EXCEPTION 'A plataforma precisa manter ao menos um superadministrador';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.role = 'superadmin'::public.app_role AND NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM pg_advisory_xact_lock(hashtext('icatrix-partners-superadmin-guard'));
    SELECT count(*) INTO v_remaining FROM public.user_roles
    WHERE role = 'superadmin'::public.app_role AND user_id <> OLD.user_id;
    IF v_remaining = 0 THEN
      RAISE EXCEPTION 'A plataforma precisa manter ao menos um superadministrador';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_last_superadmin_role ON public.user_roles;
CREATE TRIGGER guard_last_superadmin_role
BEFORE DELETE OR UPDATE OF role ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.guard_last_superadmin();

CREATE OR REPLACE FUNCTION public.manage_user_role(
  p_user_id uuid,
  p_role public.app_role,
  p_operation text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := (select auth.uid());
  v_target_has_superadmin boolean;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso restrito';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_user_id AND role = 'superadmin'::public.app_role
  ) INTO v_target_has_superadmin;

  -- A regular administrator may manage ordinary roles, never grant or revoke superadmin.
  IF (p_role = 'superadmin'::public.app_role OR v_target_has_superadmin)
     AND NOT public.has_role(v_actor, 'superadmin'::public.app_role) THEN
    RAISE EXCEPTION 'Somente um superadministrador pode conceder ou revogar esse papel';
  END IF;

  IF p_operation = 'add' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, p_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF p_operation = 'remove' THEN
    IF p_user_id = v_actor AND p_role = 'superadmin'::public.app_role THEN
      RAISE EXCEPTION 'Você não pode remover o próprio papel de superadmin';
    END IF;
    DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = p_role;
  ELSE
    RAISE EXCEPTION 'Operação inválida';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (v_actor, 'role_' || p_operation, 'user_roles', p_user_id::text,
          jsonb_build_object('role', p_role));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.manage_user_role(uuid, public.app_role, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.manage_user_role(uuid, public.app_role, text) TO authenticated, service_role;

-- Revoke table-wide SELECT, then grant only columns that are safe for the browser.
-- submit_training remains SECURITY DEFINER and continues to read correctIndex internally.
REVOKE SELECT ON public.trainings FROM authenticated;
GRANT SELECT (
  id, slug, title, description, category, sort_order, duration_minutes,
  video_url, content, material_url, passing_score, published, created_at, updated_at
) ON public.trainings TO authenticated;

CREATE OR REPLACE FUNCTION public.get_training_quiz(p_training_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_questions jsonb;
BEGIN
  IF NOT public.is_active_partner() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Conta não autorizada';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question', q.value->>'question',
        'options', coalesce(q.value->'options', '[]'::jsonb)
      )
      ORDER BY q.ordinality
    ),
    '[]'::jsonb
  )
  INTO v_questions
  FROM public.trainings t
  CROSS JOIN LATERAL jsonb_array_elements(t.quiz_questions) WITH ORDINALITY AS q(value, ordinality)
  WHERE t.id = p_training_id AND t.published;

  IF NOT EXISTS (SELECT 1 FROM public.trainings WHERE id = p_training_id AND published) THEN
    RAISE EXCEPTION 'Treinamento não encontrado';
  END IF;

  RETURN v_questions;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_training_quiz(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_training_quiz(uuid) TO authenticated, service_role;
