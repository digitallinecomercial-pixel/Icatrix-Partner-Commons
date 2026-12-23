ALTER POLICY settings_select ON public.program_settings TO authenticated USING (
  (select public.is_admin()) OR
  ((select public.is_active_partner()) AND key IN ('program', 'finance'))
);
ALTER POLICY materials_storage_read ON storage.objects TO authenticated USING (
  bucket_id = 'partner-materials' AND (
    (select public.is_admin()) OR (
      (select public.is_active_partner()) AND EXISTS (
        SELECT 1 FROM public.materials m
        WHERE m.published AND (m.file_url = storage.objects.name OR m.file_url = 'partner-materials/' || storage.objects.name)
      )
    )
  )
);
