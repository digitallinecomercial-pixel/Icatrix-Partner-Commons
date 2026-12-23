import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, MessageSquare, Phone, CalendarClock, ArrowRight, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader, SectionCard, EmptyState } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const stages = [
  ["novo_prospect", "Novo prospect"], ["primeiro_contato", "Primeiro contato"],
  ["aguardando_resposta", "Aguardando resposta"], ["interessado", "Interessado"],
  ["demonstracao_agendada", "Demonstração agendada"], ["teste_iniciado", "Teste iniciado"],
  ["conversao", "Conversão"], ["nao_convertido", "Não convertido"], ["perdido", "Perdido"],
] as const;

export const Route = createFileRoute("/_authenticated/crm")({ component: CrmPage });

type Opportunity = {
  id: string; partner_id: string; establishment: string; responsible_name: string | null;
  phone: string | null; email: string | null; city: string | null; state: string | null;
  segment: string | null; source: string | null; next_contact_at: string | null;
  notes: string | null; status: (typeof stages)[number][0]; do_not_contact: boolean; created_at: string;
};

function CrmPage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [form, setForm] = useState({ establishment: "", responsible_name: "", phone: "", email: "", city: "", state: "", segment: "", source: "prospeccao", next_contact_at: "", notes: "" });
  const [activity, setActivity] = useState("");
  const [activityType, setActivityType] = useState("mensagem");
  const { data: opportunities = [], isLoading, error } = useQuery({
    queryKey: ["crm-opportunities", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase.from("opportunities").select("*").eq("partner_id", user!.id).order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Opportunity[];
    },
  });
  const { data: activities = [] } = useQuery({
    queryKey: ["crm-activities", selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: async () => {
      const { data, error } = await supabase.from("activities").select("id,type,content,due_at,completed_at,created_at").eq("opportunity_id", selected!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const visible = useMemo(() => opportunities.filter((item) => [item.establishment, item.responsible_name, item.phone, item.email].some((v) => v?.toLowerCase().includes(search.toLowerCase()))), [opportunities, search]);
  async function createOpportunity(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    const { error } = await supabase.from("opportunities").insert({ ...form, partner_id: user.id, status: "novo_prospect", do_not_contact: false, next_contact_at: form.next_contact_at || null, email: form.email || null });
    if (error) { toast.error(error.message.includes("duplicate") ? "Este estabelecimento já está cadastrado na sua lista." : "Não foi possível salvar o prospect."); return; }
    toast.success("Prospect cadastrado.");
    setShowForm(false);
    setForm({ establishment: "", responsible_name: "", phone: "", email: "", city: "", state: "", segment: "", source: "prospeccao", next_contact_at: "", notes: "" });
    await client.invalidateQueries({ queryKey: ["crm-opportunities"] });
  }
  async function move(item: Opportunity, status: Opportunity["status"]) {
    const { error } = await supabase.from("opportunities").update({ status, converted_at: status === "conversao" ? new Date().toISOString() : null }).eq("id", item.id).eq("partner_id", user!.id);
    if (error) { toast.error("Não foi possível atualizar a etapa."); return; }
    await client.invalidateQueries({ queryKey: ["crm-opportunities"] });
    if (selected?.id === item.id) setSelected({ ...item, status });
  }
  async function addActivity(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !user || !activity.trim()) return;
    if (selected.do_not_contact && activityType !== "observacao") { toast.error("Este cadastro não autorizou contato comercial. Registre apenas observações internas."); return; }
    const { error } = await supabase.from("activities").insert({ opportunity_id: selected.id, partner_id: user.id, type: activityType, content: activity.trim() });
    if (error) { toast.error("Não foi possível registrar a atividade."); return; }
    setActivity("");
    await client.invalidateQueries({ queryKey: ["crm-activities", selected.id] });
    toast.success("Atividade registrada.");
  }
  return <div className="space-y-6">
    <PageHeader eyebrow="Operação comercial" title="CRM e funil de vendas" description="Organize seus prospects, acompanhe cada negociação e registre o histórico dos contatos." />
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar estabelecimento, responsável, telefone ou e-mail" /></div>
      <Button onClick={() => setShowForm(!showForm)}><Plus />Novo prospect</Button>
    </div>
    {showForm && <SectionCard title="Cadastrar oportunidade" description="Informe somente dados obtidos de forma legítima e respeite pedidos para não receber contato.">
      <form onSubmit={createOpportunity} className="grid gap-3 sm:grid-cols-2">
        <Input required placeholder="Nome do estabelecimento *" value={form.establishment} onChange={(e) => setForm({ ...form, establishment: e.target.value })} />
        <Input placeholder="Responsável" value={form.responsible_name} onChange={(e) => setForm({ ...form, responsible_name: e.target.value })} />
        <Input placeholder="WhatsApp / telefone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Input type="email" placeholder="E-mail" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input placeholder="Cidade" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        <Input placeholder="Estado" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
        <Input placeholder="Segmento" value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value })} />
        <Input placeholder="Origem do contato" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
        <label className="grid gap-1 text-sm text-muted-foreground">Próximo contato<Input type="datetime-local" value={form.next_contact_at} onChange={(e) => setForm({ ...form, next_contact_at: e.target.value })} /></label>
        <Textarea className="sm:col-span-2" placeholder="Observações iniciais" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <div className="flex gap-2 sm:col-span-2"><Button type="submit">Salvar prospect</Button><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button></div>
      </form>
    </SectionCard>}
    {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Carregando oportunidades…</p> : error ? <p role="alert" className="rounded-xl border p-5 text-sm text-destructive">Não foi possível carregar o CRM. Verifique sua conexão e tente novamente.</p> : visible.length === 0 ? <EmptyState title="Nenhum prospect encontrado" description="Cadastre seu primeiro estabelecimento para começar a acompanhar o funil." /> :
      <div className="grid gap-4 2xl:grid-cols-3">{stages.map(([stage, label]) => {
        const items = visible.filter((item) => item.status === stage);
        return <section key={stage} className="min-w-0 rounded-xl border bg-muted/30 p-3">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{label}</h2><span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">{items.length}</span></div>
          <div className="grid gap-2">{items.map((item) => <article key={item.id} className="rounded-lg border bg-card p-3 shadow-sm">
            <button className="w-full text-left" onClick={() => { setSelected(item); setActivityType(item.do_not_contact ? "observacao" : "mensagem"); }}><h3 className="font-semibold">{item.establishment}</h3><p className="mt-1 text-xs text-muted-foreground">{item.responsible_name || "Responsável não informado"}</p><p className="mt-2 text-xs">{item.phone || item.email || "Sem contato cadastrado"}</p>{item.do_not_contact && <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700">Cadastro concluído no ICATRIX · Não contatar sem consentimento</p>}<p className="mt-2 text-xs text-muted-foreground">{item.city}{item.state ? ` · ${item.state}` : ""}</p></button>
            <div className="mt-3 flex items-center gap-2"><select aria-label={`Etapa de ${item.establishment}`} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs" value={item.status} onChange={(e) => void move(item, e.target.value as Opportunity["status"])}>{stages.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select><Button size="icon" variant="ghost" aria-label="Ver histórico" onClick={() => setSelected(item)}><MessageSquare className="size-4" /></Button></div>
          </article>)}</div>
        </section>;
      })}</div>}
    {selected && <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setSelected(null)}><aside className="h-full w-full max-w-lg overflow-y-auto bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Histórico da oportunidade</p><h2 className="mt-1 text-xl font-bold">{selected.establishment}</h2><p className="mt-1 text-sm text-muted-foreground">{selected.responsible_name || "Responsável não informado"} · {selected.phone || "Sem telefone"}</p></div><Button variant="ghost" size="icon" onClick={() => setSelected(null)} aria-label="Fechar"><X /></Button></div>
      <div className="mt-6 space-y-3"><h3 className="font-semibold">Registrar contato ou atividade</h3><form onSubmit={addActivity} className="grid gap-2"><select className="h-10 rounded-md border bg-background px-3 text-sm" value={selected.do_not_contact ? "observacao" : activityType} onChange={(e) => setActivityType(e.target.value)} disabled={selected.do_not_contact}><option value="mensagem">Mensagem</option><option value="ligacao">Ligação</option><option value="reuniao">Reunião</option><option value="demonstracao">Demonstração</option><option value="observacao">Observação interna</option></select>{selected.do_not_contact && <p className="text-xs text-amber-700">O estabelecimento criou a conta, mas não autorizou contato comercial. Somente observações internas podem ser registradas.</p>}<Textarea required value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Descreva o que foi conversado e o próximo passo…" /><Button type="submit">Salvar atividade</Button></form></div>
      <div className="mt-7 space-y-3"><h3 className="font-semibold">Atividades registradas</h3>{activities.length ? activities.map((entry) => <article key={entry.id} className="rounded-lg border p-3"><div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground"><Phone className="size-3" />{entry.type}</div><p className="mt-2 whitespace-pre-wrap text-sm">{entry.content}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString("pt-BR")}</p></article>) : <p className="text-sm text-muted-foreground">Nenhuma atividade registrada.</p>}</div>
    </aside></div>}
  </div>;
}
