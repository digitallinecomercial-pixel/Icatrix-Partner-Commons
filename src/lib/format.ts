export const formatCurrency = (cents: number | null | undefined, currency = "BRL") =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format((cents ?? 0) / 100);

export const formatDate = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Campo_Grande" }).format(new Date(value)) : "—";

export const formatDateTime = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Campo_Grande" }).format(new Date(value)) : "—";

export const statusLabels: Record<string, string> = {
  new: "Novo", pending: "Pendente", approved: "Aprovada", rejected: "Rejeitada", suspended: "Suspensa",
  eligible: "Elegível", blocked: "Bloqueada", paid: "Paga", reversed: "Estornada", cancelled: "Cancelada",
  novo_prospect: "Novo prospect", primeiro_contato: "Primeiro contato", aguardando_resposta: "Aguardando resposta",
  interessado: "Interessado", demonstracao_agendada: "Demonstração agendada", teste_iniciado: "Teste iniciado",
  conversao: "Conversão", nao_convertido: "Não convertido", perdido: "Perdido", active: "Ativa",
  draft: "Rascunho", inactive: "Inativa", trialing: "Em teste", past_due: "Inadimplente",
  processed: "Processado", needs_review: "Requer conciliação", failed: "Falhou", ignored: "Ignorado",
  superadmin: "Superadmin", administrador: "Administrador", gerente_comercial: "Gerente comercial",
  lider_comercial: "Líder comercial", parceiro_comercial: "Parceiro comercial", cliente_indicado: "Cliente indicado",
};

export const ledgerEntryLabels: Record<string, string> = {
  commission_earned: "Comissão recebida", commission_created: "Comissão registrada", commission_reversal: "Estorno de comissão",
  commission_approved: "Comissão aprovada", commission_blocked: "Comissão bloqueada",
  withdrawal_requested: "Saque solicitado", withdrawal_reserved: "Valor reservado para saque",
  withdrawal_paid: "Saque pago", withdrawal_rejected: "Saque recusado", withdrawal_cancelled: "Saque cancelado",
  withdrawal_released: "Valor devolvido ao saldo", adjustment: "Ajuste",
};

/** Nome em português de um lançamento do financeiro; nunca mostra o código técnico em inglês. */
export const ledgerEntryLabel = (value: string | null | undefined) => ledgerEntryLabels[value ?? ""] ?? "Movimentação";

export const label = (value: string | null | undefined) => statusLabels[value ?? ""] ?? value ?? "—";

export function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    if (error.message.includes("duplicate key")) return "Este registro já existe. Revise os dados para evitar duplicidade.";
    if (error.message.includes("row-level security")) return "Você não tem permissão para esta ação.";
    return error.message;
  }
  return "Não foi possível concluir. Tente novamente.";
}

export const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "IP";
