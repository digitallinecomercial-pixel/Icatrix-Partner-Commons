import { z } from "zod";

export const signUpSchema = z.object({
  fullName: z.string().trim().min(3, "Informe seu nome completo").max(120),
  email: z.string().trim().email("Informe um e-mail válido").max(255),
  password: z.string().min(8, "Use ao menos 8 caracteres").max(72),
  phone: z.string().trim().min(8, "Informe um telefone válido").max(30),
  whatsapp: z.string().trim().min(8, "Informe um WhatsApp válido").max(30),
  city: z.string().trim().min(2, "Informe sua cidade").max(100),
  state: z.string().trim().min(2, "Informe seu estado").max(60),
  country: z.string().trim().min(2).max(80),
  experience: z.string().trim().max(2000).optional(),
  segments: z.string().trim().max(500).optional(),
  workMode: z.string().min(2, "Selecione sua forma de atuação"),
  terms: z.boolean().refine((value) => value, "Aceite os termos para continuar"),
  privacy: z.boolean().refine((value) => value, "Confirme a ciência da política de privacidade"),
});

export const opportunitySchema = z.object({
  establishment: z.string().trim().min(2, "Informe o estabelecimento").max(160),
  responsibleName: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email("E-mail inválido").max(255).optional().or(z.literal("")),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(60).optional(),
  segment: z.string().trim().max(100).optional(),
  source: z.string().trim().max(100).optional(),
  nextContactAt: z.string().optional(),
  notes: z.string().trim().max(4000).optional(),
  status: z.enum(["novo_prospect", "primeiro_contato", "aguardando_resposta", "interessado", "demonstracao_agendada", "teste_iniciado", "conversao", "nao_convertido", "perdido"]),
  doNotContact: z.boolean(),
});

export const withdrawalSchema = z.object({
  amountCents: z.number().int().positive().max(100000000),
  keyType: z.enum(["pix", "bank_transfer"]),
  key: z.string().trim().min(3, "Informe a chave de recebimento").max(180),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type OpportunityInput = z.infer<typeof opportunitySchema>;
