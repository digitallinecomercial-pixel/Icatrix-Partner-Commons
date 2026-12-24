import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Plus, Pencil, Power } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader, SectionCard, EmptyState, StatusBadge } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

const campaignSchema = z.object({
  name: z.string().trim().min(2, "Informe um nome com pelo menos 2 caracteres.").max(120),
  description: z.string().trim().max(1000).nullable(),
  code: z.string().trim().min(2, "Informe o código da campanha.").max(60).regex(/^[a-zA-Z0-9_-]+$/, "Use apenas letras, números, hífen ou sublinhado."),
  starts_at: z.string().min(1, "Informe a data de início."),
  ends_at: z.string().nullable(),
  audience: z.string().trim().max(160).nullable(),
  promo_code: z.string().trim().max(80).nullable(),
  status: z.enum(["active", "draft", "inactive"]),
}).refine((v) => !v.ends_at || new Date(v.ends_at) >= new Date(v.starts_at), { path: ["ends_at"], message: "A data final deve ser posterior ao início." });

type CampaignForm = z.infer<typeof campaignSchema>;
type Campaign = CampaignForm & { id: string; starts_at: string; ends_at: string | null };
const blank: CampaignForm = { name: "", description: null, code: "", starts_at: new Date().toISOString().slice(0, 16), ends_at: null, audience: null, promo_code: null, status: "draft" };
const toInputDate = (value: string | null) => value ? new Date(value).toISOString().slice(0, 16) : "";

export const Route = createFileRoute("/_authenticated/campanhas")({ component: Campanhas });

function Campanhas() {
  const { isAdmin, user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<CampaignForm>(blank);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["campaigns", isAdmin],
    queryFn: async () => {
      let request = supabase.from("campaigns").select("id,name,description,code,starts_at,ends_at,audience,promo_code,status").order("starts_at", { ascending: false });
      if (!isAdmin) request = request.eq("status", "active");
      const { data, error } = await request;
      if (error) throw error;
      return data ?? [];
    },
  });
  function startNew() { setEditing(null); setForm({ ...blank, starts_at: new Date().toISOString().slice(0, 16) }); setOpen(true); }
  function startEdit(c: Campaign) {
    setEditing(c.id);
    setForm({ name: c.name, description: c.description, code: c.code, starts_at: toInputDate(c.starts_at), ends_at: toInputDate(c.ends_at) || null, audience: c.audience, promo_code: c.promo_code, status: c.status as CampaignForm["status"] });
    setOpen(true);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    const parsed = campaignSchema.safeParse(form);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Revise os campos da campanha."); return; }
    setBusy(true);
    const payload = { ...parsed.data, description: parsed.data.description || null, audience: parsed.data.audience || null, promo_code: parsed.data.promo_code || null, ends_at: parsed.data.ends_at ? new Date(parsed.data.ends_at).toISOString() : null, starts_at: new Date(parsed.data.starts_at).toISOString() };
    const result = editing
      ? await supabase.from("campaigns").update(payload).eq("id", editing)
      : await supabase.from("campaigns").insert({ ...payload, created_by: user?.id ?? null });
    setBusy(false);
    if (result.error) { toast.error("Não foi possível salvar a campanha. Verifique suas permissões."); return; }
    toast.success(editing ? "Campanha atualizada." : "Campanha criada.");
    setOpen(false);
    await qc.invalidateQueries({ queryKey: ["campaigns"] });
  }
  async function toggle(c: Campaign) {
    const status = c.status === "active" ? "inactive" : "active";
    const { error } = await supabase.from("campaigns").update({ status }).eq("id", c.id);
    if (error) { toast.error("Não foi possível alterar o status da campanha."); return; }
    toast.success(status === "active" ? "Campanha ativada." : "Campanha desativada.");
    await qc.invalidateQueries({ queryKey: ["campaigns"] });
  }
  const update = (key: keyof CampaignForm, value: string) => setForm((current) => ({ ...current, [key]: value }));
  return <div className="space-y-6">
    <PageHeader eyebrow="Ações comerciais" title="Campanhas" description="Consulte campanhas oficiais ativas e utilize seus códigos nos links de indicação." actions={isAdmin ? <Button onClick={startNew}><Plus />Nova campanha</Button> : undefined} />
    {q.isLoading ? <p role="status">Carregando campanhas…</p> : q.error ? <p role="alert" className="text-destructive">Não foi possível carregar as campanhas. Tente novamente.</p> : q.data?.length ? <div className="grid gap-4 md:grid-cols-2">{q.data.map((c) => <SectionCard key={c.id} title={c.name} description={c.description ?? "Campanha oficial ICATRIX"} action={<StatusBadge status={c.status} />}>
      <p className="text-sm">Código: <strong>{c.code}</strong></p>
      {c.audience && <p className="mt-1 text-xs text-muted-foreground">Público: {c.audience}</p>}
      <p className="mt-1 text-xs text-muted-foreground">Início: {new Date(c.starts_at).toLocaleDateString("pt-BR")}{c.ends_at && " · Fim: " + new Date(c.ends_at).toLocaleDateString("pt-BR")}</p>
      {c.promo_code && <p className="mt-1 text-xs text-muted-foreground">Cupom: {c.promo_code}</p>}
      {isAdmin && <div className="mt-4 flex gap-2"><Button size="sm" variant="outline" onClick={() => startEdit(c as Campaign)}><Pencil />Editar</Button><Button size="sm" variant="outline" onClick={() => void toggle(c as Campaign)}><Power />{c.status === "active" ? "Desativar" : "Ativar"}</Button></div>}
    </SectionCard>)}</div> : <EmptyState title="Nenhuma campanha disponível" description={isAdmin ? "Crie uma campanha para disponibilizá-la aos parceiros." : "Quando a administração publicar uma campanha, ela aparecerá nesta área."} />}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? "Editar campanha" : "Nova campanha"}</DialogTitle><DialogDescription>Configure os dados e a disponibilidade da campanha.</DialogDescription></DialogHeader>
      <form onSubmit={save} className="grid gap-4">
        <label className="grid gap-1 text-sm font-medium">Nome<Input required maxLength={120} value={form.name} onChange={(e) => update("name", e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-medium">Código<Input required maxLength={60} value={form.code} onChange={(e) => update("code", e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-medium">Descrição<Textarea value={form.description ?? ""} maxLength={1000} onChange={(e) => update("description", e.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Início<Input type="datetime-local" required value={form.starts_at} onChange={(e) => update("starts_at", e.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Fim (opcional)<Input type="datetime-local" value={form.ends_at ?? ""} onChange={(e) => update("ends_at", e.target.value)} /></label></div>
        <label className="grid gap-1 text-sm font-medium">Público-alvo<Input value={form.audience ?? ""} onChange={(e) => update("audience", e.target.value)} maxLength={160} /></label>
        <label className="grid gap-1 text-sm font-medium">Código promocional<Input value={form.promo_code ?? ""} onChange={(e) => update("promo_code", e.target.value)} maxLength={80} /></label>
        <label className="grid gap-1 text-sm font-medium">Status<Select value={form.status} onValueChange={(v) => update("status", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">Rascunho</SelectItem><SelectItem value="active">Ativa</SelectItem><SelectItem value="inactive">Inativa</SelectItem></SelectContent></Select></label>
        <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar campanha"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </div>;
}
