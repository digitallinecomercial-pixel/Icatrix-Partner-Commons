-- Persist partner signup segments without changing the existing migration history.
-- The profile column is text[]; only JSON arrays are accepted from user metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_segments text[] := ARRAY[]::text[];
BEGIN
  IF jsonb_typeof(new.raw_user_meta_data->'segments') = 'array' THEN
    SELECT coalesce(
      array_agg(segment.value ORDER BY segment.ordinality),
      ARRAY[]::text[]
    )
    INTO v_segments
    FROM (
      SELECT left(trim(item.value), 80) AS value, item.ordinality
      FROM jsonb_array_elements_text(new.raw_user_meta_data->'segments')
        WITH ORDINALITY AS item(value, ordinality)
      WHERE trim(item.value) <> ''
      ORDER BY item.ordinality
      LIMIT 20
    ) AS segment;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, phone, whatsapp, city, state, country,
    experience, work_mode, segments
  )
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.email, ''),
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'whatsapp',
    new.raw_user_meta_data->>'city',
    new.raw_user_meta_data->>'state',
    coalesce(new.raw_user_meta_data->>'country', 'Brasil'),
    new.raw_user_meta_data->>'experience',
    new.raw_user_meta_data->>'work_mode',
    coalesce(v_segments, ARRAY[]::text[])
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'parceiro_comercial');

  RETURN new;
END;
$$;
