-- Admin-only reader for a training's full quiz (including the answer key), used by the quiz editor.
-- Partners keep using get_training_quiz, which never returns the answer key.
CREATE OR REPLACE FUNCTION public.get_training_quiz_admin(p_training_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_questions jsonb;
BEGIN
  IF (select auth.uid()) IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso restrito';
  END IF;

  SELECT quiz_questions INTO v_questions
  FROM public.trainings
  WHERE id = p_training_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Treinamento não encontrado';
  END IF;

  RETURN coalesce(v_questions, '[]'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_training_quiz_admin(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_training_quiz_admin(uuid) TO authenticated, service_role;