import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, Target, TrendingUp, Wallet, Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader, MetricCard, SectionCard, EmptyState } from "@/components/app/ui";
import { AdminTeamsOverviewPanel, MyTeamPanel } from "@/components/app/leadership";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const money = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n / 100);
const teamSchema = z.object({ name: z.string().trim().min(2, "Informe um nome com pelo menos 2 caracteres.").max(120), leader_id: z.string().uuid().nullable(), active: z.boolean() });
type TeamForm = z.infer<typeof teamSchema>;
type Team = TeamForm & { id: string };
type Person = { id: string; full_name: string; email: string; status: string };
const title = "Equipe — ICATRIX PARTNERS";
const description = "Monte e acompanhe a sua equipe de vendedores no ICATRIX PARTNERS.";
export const Route = createFileRoute("/_authenticated/equipe")({ head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Equipe });

function Equipe() {
  const { user, isAdmin, hasRole } = useAuth();
  const manages = isAdmin || hasRole("gerente_comercial");
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<TeamForm>({ name: "", leader_id: null, active: true });
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [managerIds, setManagerIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["team-dashboard", user?.id], enabled: !!user && manages, queryFn: async () => {
    const { data, error } = await supabase.rpc("get_team_dashboard");
    if (error) throw error;
    return data as { sellers?: number; active_sellers?: number; opportunities?: number; conversions?: number; eligible_subscriptions?: number; team_commissions_cents?: number } | null;
  } });
  const teams = useQuery({ queryKey: ["my-teams", user?.id, isAdmin], enabled: !!user && manages, queryFn: async () => {
    let request = supabase.from("teams").select("id,name,leader_id,active").order("name");
    if (!isAdmin) request = request.eq("active", true);
    const { data, error } = await request;
    if (error) throw error;
    return data ?? [];
  } });
  const people = useQuery({ queryKey: ["team-people"], enabled: isAdmin, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,full_name,email,status").eq("status", "approved").order("full_name");
    if (error) throw error;
    return (data ?? []) as Person[];
  } });
  const links = useQuery({ queryKey: ["team-links", selected], enabled: isAdmin && !!selected, queryFn: async () => {
    const [members, managers] = await Promise.all([
      supabase.from("team_members").select("user_id").eq("team_id", selected!),
      supabase.from("team_managers").select("user_id").eq("team_id", selected!),
    ]);
    if (members.error) throw members.error;
    if (managers.error) throw managers.error;
    return { members: (members.data ?? []).map((x) => x.user_id), managers: (managers.data ?? []).map((x) => x.user_id) };
  } });
  useEffect(() => {
    if (!links.data) return;
    setMemberIds(links.data.members);
    setManagerIds(links.data.managers);
  }, [links.data]);
  function newTeam() { setEditing(null); setForm({ name: "", leader_id: null, active: true }); setMemberIds([]); setManagerIds([]); setSelected(null); setOpen(true); }
  function editTeam(team: Team) { setEditing(team.id); setForm({ name: team.name, leader_id: team.leader_id, active: team.active }); setSelected(team.id); setOpen(true); }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    const parsed = teamSchema.safeParse(form);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Revise os dados da equipe."); return; }
    setBusy(true);
    const result = editing
      ? await supabase.from("teams").update(parsed.data).eq("id", editing).select("id").single()
      : await supabase.from("teams").insert(parsed.data).select("id").single();
    if (result.error || !result.data) { setBusy(false); toast.error("Não foi possível salvar a equipe. Verifique suas permissões."); return; }
    const teamId = result.data.id;
    if (editing) {
      const [oldMembers, oldManagers] = await Promise.all([
        supabase.from("team_members").select("user_id").eq("team_id", teamId),
        supabase.from("team_managers").select("user_id").eq("team_id", teamId),
      ]);
      if (oldMembers.error || oldManagers.error) { setBusy(false); toast.error("Equipe salva, mas não foi possível carregar os vínculos existentes."); await qc.invalidateQueries({ queryKey: ["my-teams"] }); return; }
      const removeMembers = (oldMembers.data ?? []).map((x) => x.user_id).filter((id) => !memberIds.includes(id));
      const removeManagers = (oldManagers.data ?? []).map((x) => x.user_id).filter((id) => !managerIds.includes(id));
      const addMembers = memberIds.filter((id) => !(oldMembers.data ?? []).some((x) => x.user_id === id)).map((user_id) => ({ team_id: teamId, user_id, active: true }));
      const addManagers = managerIds.filter((id) => !(oldManagers.data ?? []).some((x) => x.user_id === id)).map((user_id) => ({ team_id: teamId, user_id }));
      const changes = await Promise.all([
        ...removeMembers.map((id) => supabase.from("team_members").delete().eq("team_id", teamId).eq("user_id", id)),
        ...removeManagers.map((id) => supabase.from("team_managers").delete().eq("team_id", teamId).eq("user_id", id)),
        ...(addMembers.length ? [supabase.from("team_members").insert(addMembers)] : []),
        ...(addManagers.length ? [supabase.from("team_managers").insert(addManagers)] : []),
      ]);
      const failed = changes.some((change) => change.error);
      setBusy(false);
      if (failed) { toast.error("Equipe salva, mas houve falha ao atualizar um ou mais vínculos."); }
      else toast.success("Equipe e vínculos atualizados.");
    } else {
      setBusy(false);
      toast.success("Equipe criada. Edite-a para vincular integrantes e gestores.");
    }
    setOpen(false);
    await Promise.all([qc.invalidateQueries({ queryKey: ["my-teams"] }), qc.invalidateQueries({ queryKey: ["team-links"] }), qc.invalidateQueries({ queryKey: ["team-dashboard"] }), qc.invalidateQueries({ queryKey: ["admin-teams-overview"] }), qc.invalidateQueries({ queryKey: ["leadership-status"] })]);
  }
  return <div className="space-y-6">
    <PageHeader eyebrow="Gestão colaborativa" title="Equipe" description="Monte a sua equipe de vendedores e acompanhe os resultados. A comissão de liderança vale só sobre vendas reais dos vendedores diretos da sua equipe, em um único nível." actions={isAdmin ? <Button onClick={newTeam}><Plus />Nova equipe</Button> : undefined} />
    <MyTeamPanel />
    {isAdmin && <AdminTeamsOverviewPanel />}
    {manages && <>
    {q.isLoading ? <p role="status">Carregando indicadores…</p> : q.error ? <p role="alert" className="text-destructive">Não foi possível consultar os indicadores da equipe.</p> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><MetricCard title="Integrantes" value={q.data?.sellers ?? "—"} icon={<Users />} /><MetricCard title="Ativos nos últimos 30 dias" value={q.data?.active_sellers ?? "—"} icon={<TrendingUp />} /><MetricCard title="Oportunidades" value={q.data?.opportunities ?? "—"} icon={<Target />} /><MetricCard title="Conversões" value={q.data?.conversions ?? "—"} icon={<Target />} /><MetricCard title="Assinaturas ativas" value={q.data?.eligible_subscriptions ?? "—"} icon={<Users />} /><MetricCard title="Comissões da equipe" value={money(q.data?.team_commissions_cents ?? 0)} icon={<Wallet />} /></div>}
    <SectionCard title={isAdmin ? "Gerenciar equipes manualmente" : "Equipes disponíveis"} description={isAdmin ? "Crie equipes e ajuste líderes, integrantes e gestores. Cada parceiro lidera no máximo uma equipe e participa de uma só." : "Equipes ativas vinculadas ao seu acesso."}>
      {teams.isLoading ? <p role="status">Carregando equipes…</p> : teams.error ? <p role="alert" className="text-destructive">Não foi possível carregar as equipes.</p> : teams.data?.length ? <div className="divide-y">{teams.data.map((team) => <div key={team.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{team.name}</p><p className="text-xs text-muted-foreground">{team.active ? "Ativa" : "Inativa"}</p></div>{isAdmin && <Button size="sm" variant="outline" onClick={() => editTeam(team as Team)}><Pencil />Gerenciar</Button>}</div>)}</div> : <EmptyState description={isAdmin ? "Nenhuma equipe cadastrada. Crie a primeira equipe para começar." : "Nenhuma equipe ativa foi vinculada ao seu usuário."} />}
    </SectionCard>
    </>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing ? "Gerenciar equipe" : "Nova equipe"}</DialogTitle><DialogDescription>Defina o nome, líder e vínculos de integrantes e gestores.</DialogDescription></DialogHeader>
      <form onSubmit={save} className="grid gap-4">
        <label className="grid gap-1 text-sm font-medium">Nome da equipe<Input required maxLength={120} value={form.name} onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))} /></label>
        <label className="grid gap-1 text-sm font-medium">Líder da equipe<Select value={form.leader_id ?? "none"} onValueChange={(v) => setForm((f) => ({ ...f, leader_id: v === "none" ? null : v }))}><SelectTrigger><SelectValue placeholder="Selecione um líder" /></SelectTrigger><SelectContent><SelectItem value="none">Sem líder definido</SelectItem>{people.data?.map((person) => <SelectItem key={person.id} value={person.id}>{person.full_name} · {person.email}</SelectItem>)}</SelectContent></Select></label>
        <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={form.active} onCheckedChange={(checked) => setForm((v) => ({ ...v, active: checked === true }))} />Equipe ativa</label>
        {editing && <><div className="grid gap-2"><h3 className="text-sm font-semibold">Integrantes</h3>{people.isLoading ? <p className="text-sm text-muted-foreground">Carregando parceiros…</p> : people.error ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os parceiros.</p> : people.data?.map((person) => <label key={person.id} className="flex items-center gap-2 text-sm"><Checkbox checked={memberIds.includes(person.id)} onCheckedChange={(checked) => setMemberIds((ids) => checked ? [...ids, person.id] : ids.filter((id) => id !== person.id))} />{person.full_name} <span className="text-muted-foreground">({person.email})</span></label>)}</div>
        <div className="grid gap-2"><h3 className="text-sm font-semibold">Gestores</h3>{people.data?.map((person) => <label key={person.id} className="flex items-center gap-2 text-sm"><Checkbox checked={managerIds.includes(person.id)} onCheckedChange={(checked) => setManagerIds((ids) => checked ? [...ids, person.id] : ids.filter((id) => id !== person.id))} />{person.full_name} <span className="text-muted-foreground">({person.email})</span></label>)}</div></>}
        {editing && links.isLoading && <p className="text-sm text-muted-foreground">Carregando vínculos atuais…</p>}
        <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy || (editing !== null && links.isLoading)}>{busy ? "Salvando…" : "Salvar equipe"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </div>;
}
