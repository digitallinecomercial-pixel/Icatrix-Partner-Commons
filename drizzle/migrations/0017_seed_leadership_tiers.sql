INSERT INTO public.commission_rules (name, percentage, category, region, priority, active, min_active_sellers)
SELECT v.name, v.percentage, 'lideranca', '*', 100, true, v.min_active
FROM (VALUES
  ('Liderança · Faixa 1 (1 a 9 vendedores ativos)', 0.02, 1),
  ('Liderança · Faixa 2 (10 a 24 vendedores ativos)', 0.03, 10),
  ('Liderança · Faixa 3 (25 ou mais vendedores ativos)', 0.05, 25)
) AS v(name, percentage, min_active)
WHERE NOT EXISTS (
  SELECT 1 FROM public.commission_rules cr
  WHERE cr.category = 'lideranca' AND cr.min_active_sellers = v.min_active
);

INSERT INTO public.program_settings (key, value, description)
VALUES ('leadership', '{"min_active_clients": 10, "active_window_days": 30, "levels": 1}'::jsonb,
  'Liberação de equipe e critério de vendedor ativo para a comissão de liderança')
ON CONFLICT (key) DO NOTHING;