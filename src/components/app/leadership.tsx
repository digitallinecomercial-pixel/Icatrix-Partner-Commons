import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MessageCircle, PartyPopper, Rocket, Share2, TrendingUp, Trophy, UserMinus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { MetricCard, SectionCard, EmptyState, StatusBadge } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { createMyTeam, removeTeamMember } from "@/lib/partner.functions";
import { adminTeamsOverviewOptions, formatPercent, leadershipStatusOptions, nextLeadershipTier, tierRangeLabel, whatsappLink, type LeadershipStatus, type TeamMemberStatus } from "@/lib/leadership";

const firstName = (name: string) => name.trim().split(" ")[0] || "parceiro";

function UnlockProgress({ status }: { status: LeadershipStatus }) {
  const done = Math.min(status.active_clients, status.required_clients);
  return <div>
    <p className="text-sm font-semibold">{done} de {status.required_clients} clientes ativos para liberar sua equipe</p>
    <Progress className="mt-3 h-2.5" value={(done / status.required_clients) * 100} aria-label="Progresso para liberar a equipe" />
    <p className="mt-3 text-sm leading-6 text-muted-foreground">Faltam {status.required_clients - done} cliente(s) ativo(s). Conta como cliente ativo quem assinou pelo seu link e está com o pagamento em dia.</p>
  </div>;
}

/** Aviso no painel inicial: progresso até 10 clientes ou convite para montar a equipe. */
export function LeadershipBanner() {
  const status = useQuery(leadershipStatusOptions());
  if (!status.data || status.data.team) return null;
  if (status.data.can_build_team) return <div className="mb-6 grid gap-4 rounded-2xl border bg-success p-5 text-success-foreground sm:flex sm:items-center sm:justify-between">
    <div className="flex min-w-0 items-start gap-3"><PartyPopper className="mt-0.5 size-6 shrink-0" /><div className="min-w-0"><p className="font-display text-lg font-bold">Parabéns! Você já pode montar a sua equipe.</p><p className="mt-1 text-sm leading-6">Você chegou a {status.data.active_clients} clientes ativos. Agora pode convidar vendedores e ganhar uma comissão extra sobre as vendas deles.</p></div></div>
    <Button asChild className="shrink-0"><Link to="/equipe">Montar minha equipe</Link></Button>
  </div>;
  return <div className="mb-6 rounded-2xl border bg-card p-5 shadow-card"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><Rocket className="size-5" /></span><div className="min-w-0 flex-1"><UnlockProgress status={status.data} /></div></div></div>;
}

function Tiers({ status }: { status: LeadershipStatus }) {
  const next = nextLeadershipTier(status.active_sellers, status.tiers);
  return <SectionCard title="Sua comissão de liderança" description={`Vale sobre as vendas diretas dos vendedores da sua equipe, sem tirar nada da comissão deles. Vendedor ativo é quem fez pelo menos 1 venda nova paga nos últimos ${status.window_days} dias.`}>
    <div className="grid gap-3 sm:grid-cols-3">{status.tiers.map((tier) => {
      const current = status.current_percentage > 0 && tier.percentage === status.current_percentage;
      return <div key={tier.min_active_sellers} className={cn("rounded-xl border p-4", current && "border-primary bg-accent")}>
        <p className="font-display text-2xl font-extrabold">{formatPercent(tier.percentage)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tierRangeLabel(tier, status.tiers)}</p>
        {current && <Badge className="mt-3">Sua faixa atual</Badge>}
      </div>;
    })}</div>
    <p className="mt-4 text-sm leading-6 text-muted-foreground">{status.active_sellers === 0 ? "Nenhum vendedor da equipe fez venda nova no período, então a comissão de liderança fica pausada até a próxima venda." : next ? `Faltam ${next.min_active_sellers - status.active_sellers} vendedor(es) ativo(s) para subir para ${formatPercent(next.percentage)}.` : "Você está na faixa máxima."}</p>
  </SectionCard>;
}

function InviteCard({ status }: { status: LeadershipStatus }) {
  if (!status.team) return null;
  const link = `${window.location.origin}/cadastro?equipe=${status.team.invite_code}`;
  const message = `Venha vender o ICATRIX comigo na equipe ${status.team.name}! Faça seu cadastro por este link: ${link}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link); toast.success("Link de convite copiado."); }
    catch { toast.error("Não foi possível copiar. Selecione o link e copie manualmente."); }
  }
  return <SectionCard title="Convide vendedores" description="Quem se cadastrar por este link já entra na sua equipe. A liberação do acesso continua dependendo da aprovação da administração.">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <Input readOnly value={link} aria-label="Link de convite da equipe" onFocus={(event) => event.target.select()} />
      <Button variant="outline" onClick={() => void copy()}><Copy />Copiar link</Button>
      <Button asChild><a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><Share2 />Enviar no WhatsApp</a></Button>
    </div>
  </SectionCard>;
}

function MemberRow({ member, status, onRemove }: { member: TeamMemberStatus; status: LeadershipStatus; onRemove: (member: TeamMemberStatus) => void }) {
  const congrats = whatsappLink(member.whatsapp, `Parabéns, ${firstName(member.full_name)}! Você chegou a ${member.active_clients} clientes ativos no ICATRIX PARTNERS e agora pode montar a sua própria equipe de vendedores. Entre no portal, abra o menu Equipe e crie a sua.`);
  const contact = whatsappLink(member.whatsapp, `Olá, ${firstName(member.full_name)}! Tudo bem?`);
  return <article className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="truncate">{member.full_name || "Vendedor"}</strong>
        {member.status !== "approved" ? <StatusBadge status={member.status} /> : member.new_sales > 0 ? <Badge className="border-0 bg-success text-success-foreground">Ativo no período</Badge> : <Badge variant="secondary">Sem venda nova no período</Badge>}
        {member.can_build_team && <Badge className="border-0 bg-warning text-warning-foreground"><Trophy className="mr-1 size-3" />Apto a montar equipe · {status.required_clients}+ clientes</Badge>}
      </div>
      <p className="text-sm text-muted-foreground">{member.status === "pending" ? "Aguardando aprovação da administração." : `${member.active_clients} cliente(s) ativo(s) · ${member.new_sales} venda(s) nova(s) em ${status.window_days} dias · gerou ${formatCurrency(member.generated_cents)} para você`}</p>
      {member.city && <p className="text-xs text-muted-foreground">{member.city}</p>}
    </div>
    <div className="flex flex-wrap gap-2">
      {member.can_build_team && congrats && <Button size="sm" asChild><a href={congrats} target="_blank" rel="noreferrer"><PartyPopper />Dar os parabéns</a></Button>}
      {contact && <Button size="sm" variant="outline" asChild><a href={contact} target="_blank" rel="noreferrer"><MessageCircle />WhatsApp</a></Button>}
      <Button size="sm" variant="outline" className="text-destructive" onClick={() => onRemove(member)}><UserMinus />Remover da equipe</Button>
    </div>
  </article>;
}

/** Área de equipe do parceiro: progresso, criação da equipe e gestão dos vendedores. */
export function MyTeamPanel() {
  const qc = useQueryClient();
  const status = useQuery(leadershipStatusOptions());
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<TeamMemberStatus | null>(null);
  const create = useServerFn(createMyTeam);
  const remove = useServerFn(removeTeamMember);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["leadership-status"] }), qc.invalidateQueries({ queryKey: ["admin-teams-overview"] }), qc.invalidateQueries({ queryKey: ["my-teams"] }), qc.invalidateQueries({ queryKey: ["team-dashboard"] })]);
  const createTeam = useMutation({
    mutationFn: (teamName: string) => create({ data: { name: teamName } }),
    onSuccess: async () => { toast.success("Equipe criada! Agora é só convidar seus vendedores."); setName(""); await refresh(); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível criar a equipe."),
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => remove({ data: { userId } }),
    onSuccess: async () => { toast.success("Vendedor removido da sua equipe."); setRemoving(null); await refresh(); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível remover o vendedor."),
  });

  if (status.isLoading) return <p role="status">Carregando sua equipe…</p>;
  if (status.error || !status.data) return <p role="alert" className="text-destructive">Não foi possível carregar os dados da sua equipe.</p>;
  const data = status.data;
  const memberNote = data.member_of && <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Você faz parte da equipe <strong className="text-foreground">{data.member_of.team_name}</strong>{data.member_of.leader_name ? <>, liderada por <strong className="text-foreground">{data.member_of.leader_name}</strong></> : null}. Suas comissões de 30% continuam integrais.</p>;

  if (!data.team) return <div className="space-y-6">
    {memberNote}
    {data.can_build_team ? <SectionCard title="Parabéns! Sua equipe está liberada" description={`Você chegou a ${data.active_clients} clientes ativos. Dê um nome para a sua equipe e comece a convidar vendedores.`}>
      <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={(event) => { event.preventDefault(); if (name.trim().length < 2) { toast.error("Informe um nome com pelo menos 2 letras."); return; } createTeam.mutate(name.trim()); }}>
        <Input value={name} maxLength={120} placeholder="Nome da equipe (ex.: Time Campo Grande)" aria-label="Nome da equipe" onChange={(event) => setName(event.target.value)} />
        <Button type="submit" disabled={createTeam.isPending}>{createTeam.isPending ? "Criando…" : "Criar minha equipe"}</Button>
      </form>
      <p className="mt-4 text-sm leading-6 text-muted-foreground">Você ganha de 2% a 5% sobre as vendas diretas dos seus vendedores, sem tirar nada dos 30% deles.</p>
    </SectionCard> : <SectionCard title="Monte a sua equipe" description="A montagem de equipe é liberada automaticamente quando você atingir a meta de clientes ativos."><UnlockProgress status={data} /></SectionCard>}
  </div>;

  const totalEarned = data.totals.pending_cents + data.totals.approved_cents + data.totals.paid_cents;
  return <div className="space-y-6">
    {memberNote}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard title="Vendedores na equipe" value={data.members.length} helper={data.team.name} icon={<Users />} />
      <MetricCard title={`Ativos em ${data.window_days} dias`} value={data.active_sellers} helper="Com pelo menos 1 venda nova paga" icon={<TrendingUp />} />
      <MetricCard title="Sua faixa atual" value={data.current_percentage > 0 ? formatPercent(data.current_percentage) : "—"} helper="Sobre as vendas diretas da equipe" icon={<Trophy />} />
      <MetricCard title="Ganhos de liderança" value={formatCurrency(totalEarned)} helper={`${formatCurrency(data.totals.approved_cents)} aprovados · ${formatCurrency(data.totals.paid_cents)} pagos`} icon={<Wallet />} />
    </div>
    <InviteCard status={data} />
    <Tiers status={data} />
    <SectionCard title="Vendedores da sua equipe" description="Acompanhe quem está vendendo. Remover alguém da equipe não exclui a conta dele no portal.">
      {data.members.length ? <div className="divide-y">{data.members.map((member) => <MemberRow key={member.id} member={member} status={data} onRemove={setRemoving} />)}</div> : <EmptyState title="Sua equipe ainda está vazia" description="Envie o link de convite acima para os vendedores que vão trabalhar com você." />}
    </SectionCard>
    <AlertDialog open={removing !== null} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Remover {removing?.full_name || "vendedor"} da equipe?</AlertDialogTitle><AlertDialogDescription>Ele continua com a conta e as comissões dele no portal, mas você deixa de ganhar comissão de liderança sobre as próximas vendas dele.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction disabled={removeMember.isPending} onClick={(event) => { event.preventDefault(); if (removing) removeMember.mutate(removing.id); }}>{removeMember.isPending ? "Removendo…" : "Remover da equipe"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}

/** Visão da administração: todas as equipes, líderes, vendedores e comissões de liderança. */
export function AdminTeamsOverviewPanel() {
  const qc = useQueryClient();
  const overview = useQuery(adminTeamsOverviewOptions());
  const remove = useServerFn(removeTeamMember);
  const removeMember = useMutation({
    mutationFn: (userId: string) => remove({ data: { userId } }),
    onSuccess: async () => { toast.success("Vendedor removido da equipe."); await Promise.all([qc.invalidateQueries({ queryKey: ["admin-teams-overview"] }), qc.invalidateQueries({ queryKey: ["team-links"] })]); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível remover o vendedor."),
  });
  if (overview.isLoading) return <p role="status">Carregando equipes…</p>;
  if (overview.error || !overview.data) return <p role="alert" className="text-destructive">Não foi possível carregar a visão das equipes.</p>;
  const data = overview.data;
  return <div className="space-y-6">
    <SectionCard title="Todas as equipes" description={`Líderes, vendedores e comissões de liderança de toda a operação. Vendedor ativo: 1 venda nova paga nos últimos ${data.window_days} dias.`}>
      {data.teams.length ? <div className="grid gap-4">{data.teams.map((team) => <article key={team.id} className="rounded-xl border p-4">
        <div className="grid gap-3 sm:flex sm:items-start sm:justify-between">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-display text-base font-bold">{team.name}</h3><StatusBadge status={team.active ? "active" : "inactive"} /></div><p className="mt-1 text-sm text-muted-foreground">Líder: {team.leader ? `${team.leader.full_name || "Sem nome"} · ${team.leader.email}` : "sem líder definido"}</p><p className="text-xs text-muted-foreground">Código de convite: {team.invite_code}</p></div>
          <dl className="grid shrink-0 grid-cols-3 gap-4 text-sm"><div><dt className="text-xs text-muted-foreground">Vendedores</dt><dd className="font-semibold">{team.members.length}</dd></div><div><dt className="text-xs text-muted-foreground">Ativos / faixa</dt><dd className="font-semibold">{team.active_sellers} · {team.current_percentage > 0 ? formatPercent(team.current_percentage) : "—"}</dd></div><div><dt className="text-xs text-muted-foreground">Liderança</dt><dd className="font-semibold">{formatCurrency(team.leadership_cents)}</dd></div></dl>
        </div>
        {team.members.length ? <div className="mt-3 divide-y border-t">{team.members.map((member) => <div key={member.id} className="grid gap-2 py-3 sm:flex sm:items-center sm:justify-between">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-medium">{member.full_name || "Sem nome"}</p>{member.status !== "approved" && <StatusBadge status={member.status} />}{member.can_build_team && <Badge className="border-0 bg-warning text-warning-foreground">Apto a montar equipe</Badge>}</div><p className="truncate text-xs text-muted-foreground">{member.email} · {member.active_clients} cliente(s) ativo(s) · {member.new_sales} venda(s) nova(s) no período</p></div>
          <Button size="sm" variant="outline" className="shrink-0 text-destructive" disabled={removeMember.isPending} onClick={() => removeMember.mutate(member.id)}><UserMinus />Remover</Button>
        </div>)}</div> : <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">Nenhum vendedor nesta equipe ainda.</p>}
      </article>)}</div> : <EmptyState title="Nenhuma equipe criada" description={`As equipes aparecem aqui quando um parceiro atingir ${data.required_clients} clientes ativos e criar a dele, ou quando você criar uma manualmente.`} />}
    </SectionCard>
    <SectionCard title="Parceiros aptos a montar equipe" description={`Já atingiram ${data.required_clients} clientes ativos e ainda não criaram a equipe.`}>
      {data.ready_partners.length ? <div className="divide-y">{data.ready_partners.map((partner) => <div key={partner.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{partner.full_name || "Sem nome"}</p><p className="truncate text-xs text-muted-foreground">{partner.email}</p></div><Badge variant="secondary">{partner.active_clients} clientes ativos</Badge></div>)}</div> : <p className="text-sm text-muted-foreground">Nenhum parceiro atingiu a meta ainda.</p>}
    </SectionCard>
  </div>;
}
