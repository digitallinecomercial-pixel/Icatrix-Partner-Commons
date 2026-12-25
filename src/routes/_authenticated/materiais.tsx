import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Pencil, Plus, Power, Upload } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader, SectionCard, EmptyState, StatusBadge } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const materialSchema = z.object({
  title: z.string().trim().min(2, "Informe um título com pelo menos 2 caracteres.").max(160),
  description: z.string().trim().max(1000),
  type: z.string().trim().min(1, "Informe o tipo do material.").max(60),
  tag: z.string().trim().max(60),
  content: z.string().max(30000),
  published: z.boolean(),
});
type MaterialForm = z.infer<typeof materialSchema>;
type Material = MaterialForm & { id: string; file_url: string | null; created_at?: string };
const blank: MaterialForm = { title: "", description: "", type: "Documento", tag: "", content: "", published: false };

export const Route = createFileRoute("/_authenticated/materiais")({ component: Materiais });

function Materiais() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<MaterialForm>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["partner-materials", isAdmin],
    queryFn: async () => {
      let request = supabase.from("materials").select("id,title,description,type,file_url,content,tag,published,created_at").order("created_at", { ascending: false });
      if (!isAdmin) request = request.eq("published", true);
      const { data, error } = await request;
      if (error) throw error;
      return (data ?? []) as Material[];
    },
  });

  function startNew() {
    setEditing(null);
    setForm(blank);
    setFile(null);
    setCurrentFile(null);
    setOpen(true);
  }
  function startEdit(material: Material) {
    setEditing(material.id);
    setForm({
      title: material.title,
      description: material.description ?? "",
      type: material.type,
      tag: material.tag ?? "",
      content: material.content ?? "",
      published: material.published,
    });
    setFile(null);
    setCurrentFile(material.file_url);
    setOpen(true);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    const parsed = materialSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revise os dados do material.");
      return;
    }
    setBusy(true);
    let fileUrl = currentFile;
    try {
      if (file) {
        const safeName = file.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-100);
        const path = "materials/" + crypto.randomUUID() + "-" + safeName;
        const { error: uploadError } = await supabase.storage.from("partner-materials").upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });
        if (uploadError) throw uploadError;
        fileUrl = path;
      }
      const payload = {
        title: parsed.data.title,
        description: parsed.data.description || null,
        type: parsed.data.type,
        tag: parsed.data.tag || null,
        content: parsed.data.content || null,
        file_url: fileUrl,
        published: parsed.data.published,
      };
      const result = editing
        ? await supabase.from("materials").update(payload).eq("id", editing)
        : await supabase.from("materials").insert({ ...payload, created_by: user?.id ?? null });
      if (result.error) throw result.error;
      toast.success(editing ? "Material atualizado." : "Material criado.");
      setOpen(false);
      setFile(null);
      await qc.invalidateQueries({ queryKey: ["partner-materials"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o material. Verifique suas permissões e o bucket.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle(material: Material) {
    if (!isAdmin) return;
    const published = !material.published;
    const { error } = await supabase.from("materials").update({ published }).eq("id", material.id);
    if (error) { toast.error("Não foi possível alterar a publicação do material."); return; }
    toast.success(published ? "Material publicado." : "Material despublicado.");
    await qc.invalidateQueries({ queryKey: ["partner-materials"] });
  }
  async function download(material: Material) {
    try {
      if (material.file_url) {
        const path = material.file_url.replace(/^partner-materials\//, "");
        const { data, error } = await supabase.storage.from("partner-materials").createSignedUrl(path, 90);
        if (error) throw error;
        if (user) await supabase.from("material_downloads").insert({ material_id: material.id, user_id: user.id });
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
      } else if (material.content) {
        const blob = new Blob([material.content], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = material.title.replace(/[^a-z0-9-_]/gi, "-") + ".txt";
        a.click();
        URL.revokeObjectURL(url);
        if (user) await supabase.from("material_downloads").insert({ material_id: material.id, user_id: user.id });
      } else toast.info("Este material ainda não possui arquivo ou conteúdo publicado.");
    } catch {
      toast.error("Não foi possível abrir o material. Verifique sua permissão ou tente novamente.");
    }
  }
  const update = (key: keyof MaterialForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  return <div className="space-y-6">
    <PageHeader eyebrow="Ferramentas de divulgação" title="Biblioteca de materiais" description="Acesse conteúdos oficiais, roteiros e arquivos para apoiar suas conversas comerciais." actions={isAdmin ? <Button onClick={startNew}><Plus />Novo material</Button> : undefined} />
    {q.isLoading ? <p role="status">Carregando materiais…</p> : q.error ? <p role="alert" className="text-destructive">Não foi possível carregar a biblioteca. Tente novamente.</p> : q.data?.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{q.data.map((m) => <SectionCard key={m.id} title={m.title} description={m.description ?? ""} action={isAdmin ? <StatusBadge status={m.published ? "published" : "draft"} /> : undefined}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><FileText className="size-4" />{m.type}{m.tag && " · " + m.tag}</div>
      <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => void download(m)}><Download />Abrir material</Button>{isAdmin && <><Button size="sm" variant="outline" onClick={() => startEdit(m)}><Pencil />Editar</Button><Button size="sm" variant="outline" onClick={() => void toggle(m)}><Power />{m.published ? "Despublicar" : "Publicar"}</Button></>}</div>
    </SectionCard>)}</div> : <EmptyState title={isAdmin ? "Nenhum material cadastrado" : "Biblioteca em preparação"} description={isAdmin ? "Cadastre o primeiro material para disponibilizá-lo aos parceiros." : "Os materiais publicados pela administração aparecerão aqui."} />}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? "Editar material" : "Novo material"}</DialogTitle><DialogDescription>Cadastre o conteúdo e, se necessário, envie um arquivo para a biblioteca privada.</DialogDescription></DialogHeader>
      <form onSubmit={save} className="grid gap-4">
        <label className="grid gap-1 text-sm font-medium">Título<Input required maxLength={160} value={form.title} onChange={(e) => update("title", e.target.value)} /></label>
        <label className="grid gap-1 text-sm font-medium">Descrição<Textarea maxLength={1000} value={form.description} onChange={(e) => update("description", e.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Tipo<Input required maxLength={60} value={form.type} onChange={(e) => update("type", e.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Etiqueta<Input maxLength={60} value={form.tag} onChange={(e) => update("tag", e.target.value)} /></label></div>
        <label className="grid gap-1 text-sm font-medium">Conteúdo textual<Textarea rows={6} maxLength={30000} value={form.content} onChange={(e) => update("content", e.target.value)} /></label>
        <label className="grid gap-2 text-sm font-medium"><span className="flex items-center gap-2"><Upload className="size-4" />Arquivo para download</span><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />{currentFile && <span className="text-xs text-muted-foreground">Arquivo atual: {currentFile.split("/").pop()}</span>}</label>
        <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={form.published} onCheckedChange={(checked) => update("published", checked === true)} />Publicar para os parceiros</label>
        <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar material"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </div>;
}
