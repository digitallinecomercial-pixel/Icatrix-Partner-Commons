import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Pencil, Plus, Power, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { submitTraining } from "@/lib/partner.functions";
import { withPendingMigrationRpc } from "@/lib/pending-migration-rpc";
import { PageHeader, SectionCard, EmptyState, StatusBadge } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TrainingVideo } from "@/components/app/training-video";

const trainingSchema = z.object({
  title: z.string().trim().min(2, "Informe um título com pelo menos 2 caracteres.").max(160),
  description: z.string().trim().max(1000),
  category: z.string().trim().min(1, "Informe a categoria.").max(80),
  duration_minutes: z.number().int().min(1).max(1440),
  video_url: z.string().trim().url("Informe uma URL de vídeo válida.").or(z.literal("")),
  content: z.string().trim().min(1, "Informe o conteúdo do treinamento.").max(50000),
  material_url: z.string().trim().url("Informe uma URL de material válida.").or(z.literal("")),
  passing_score: z.number().int().min(0).max(100),
  sort_order: z.number().int().min(0).max(100000),
  published: z.boolean(),
});
type TrainingForm = z.infer<typeof trainingSchema>;
type QuizQuestion = { question: string; options: string[] };
type AdminQuizQuestion = { question: string; options: string[]; correct_index: number };
const adminQuizQuestionSchema = z.object({ question: z.string().trim().min(5, "Escreva um enunciado com pelo menos 5 caracteres.").max(1000), options: z.array(z.string().trim().min(1, "Preencha todas as opções.").max(300)).min(2, "Adicione pelo menos duas opções.").max(6, "Use no máximo seis opções."), correct_index: z.number().int().min(0) }).refine((q) => q.correct_index < q.options.length, "Selecione uma opção correta válida.");
const adminQuizSchema = z.array(adminQuizQuestionSchema).max(30, "A prova aceita no máximo 30 perguntas.");
type Training = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  duration_minutes: number;
  video_url: string | null;
  content: string;
  material_url: string | null;
  quiz_questions: QuizQuestion[];
  passing_score: number;
  sort_order: number;
  published: boolean;
};
type TrainingCard = Omit<Training, "quiz_questions">;
type StoredQuizQuestion = { question?: unknown; options?: unknown; correctIndex?: unknown };
type TrainingResult = { passed: boolean; score: number };
const blank: TrainingForm = {
  title: "", description: "", category: "Geral", duration_minutes: 10,
  video_url: "", content: "", material_url: "", passing_score: 70,
  sort_order: 0, published: false,
};

export const Route = createFileRoute("/_authenticated/universidade")({
  component: Universidade,
  head: () => ({ meta: [
    { title: "Universidade | ICATRIX PARTNERS" },
    { name: "description", content: "Treinamentos e demonstrações para parceiros ICATRIX." },
    { property: "og:title", content: "Universidade | ICATRIX PARTNERS" },
    { property: "og:description", content: "Treinamentos e demonstrações para parceiros ICATRIX." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function Universidade() {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [active, setActive] = useState<Training | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<TrainingForm>(blank);
  const [quizQuestions, setQuizQuestions] = useState<AdminQuizQuestion[]>([]);
  const trainings = useQuery({
    queryKey: ["trainings", isAdmin],
    queryFn: async (): Promise<TrainingCard[]> => {
      let request = supabase
        .from("trainings")
        .select("id,slug,title,description,category,duration_minutes,video_url,content,material_url,passing_score,sort_order,published")
        .order("sort_order");
      if (!isAdmin) request = request.eq("published", true);
      const { data, error } = await request;
      if (error) throw error;
      return (data ?? []) as TrainingCard[];
    },
  });
  const progress = useQuery({
    queryKey: ["training-progress", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("training_progress")
        .select("training_id,progress_percent,quiz_score,completed_at,certificate_code")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function openTraining(training: TrainingCard) {
    setBusy(true);
    try {
      const { data, error } = await withPendingMigrationRpc(supabase).rpc("get_training_quiz", { p_training_id: training.id });
      if (error) throw error;
      setActive({ ...training, quiz_questions: (data ?? []) as unknown as QuizQuestion[] });
      setAnswers([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir a avaliação.");
    } finally {
      setBusy(false);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    setBusy(true);
    try {
      const result = await submitTraining({ data: { trainingId: active.id, answers } });
      toast.success((result as TrainingResult)?.passed
        ? "Aprovado! Seu certificado foi registrado."
        : "Nota: " + ((result as TrainingResult)?.score ?? 0) + "%. Revise o conteúdo e tente novamente.");
      setActive(null);
      await qc.invalidateQueries({ queryKey: ["training-progress"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar a avaliação.");
    } finally {
      setBusy(false);
    }
  }

  function newTraining() {
    setEditing(null);
    setEditingSlug(null);
    setForm({ ...blank, sort_order: trainings.data?.length ?? 0 });
    setQuizQuestions([]);
    setAdminOpen(true);
  }
  async function editTraining(training: TrainingCard) {
    // The answer key is never sent with the list; administrators load it on demand.
    const { data, error } = await supabase.rpc("get_training_quiz_admin", { p_training_id: training.id });
    if (error) { toast.error("Não foi possível carregar a prova deste treinamento."); return; }
    const stored = (Array.isArray(data) ? data : []) as StoredQuizQuestion[];
    setQuizQuestions(stored.map((q) => {
      const options = Array.isArray(q.options) ? q.options.map((o) => String(o)) : [];
      const correct = Number(q.correctIndex);
      return { question: typeof q.question === "string" ? q.question : "", options, correct_index: Number.isInteger(correct) && correct >= 0 && correct < options.length ? correct : 0 };
    }));
    setEditing(training.id);
    setEditingSlug(training.slug);
    setForm({
      title: training.title,
      description: training.description ?? "",
      category: training.category,
      duration_minutes: training.duration_minutes,
      video_url: training.video_url ?? "",
      content: training.content ?? "",
      material_url: training.material_url ?? "",
      passing_score: training.passing_score,
      sort_order: training.sort_order,
      published: training.published,
    });
    setAdminOpen(true);
  }
  async function saveTraining(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    const parsed = trainingSchema.safeParse(form);
    const parsedQuiz = adminQuizSchema.safeParse(quizQuestions);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Revise os dados do treinamento.");
      return;
    }
    if (!parsedQuiz.success) {
      toast.error(parsedQuiz.error.issues[0]?.message ?? "Revise as perguntas da prova.");
      return;
    }
    setBusy(true);
    const payload = {
      ...parsed.data,
      description: parsed.data.description,
      video_url: parsed.data.video_url || null,
      material_url: parsed.data.material_url || null,
      // Stored with the key the server-side grader reads (correctIndex).
      quiz_questions: parsedQuiz.data.map((q) => ({ question: q.question, options: q.options, correctIndex: q.correct_index })),
      slug: editingSlug ?? (parsed.data.title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + crypto.randomUUID().slice(0, 8)),
    };
    const result = editing
      ? await supabase.from("trainings").update(payload).eq("id", editing)
      : await supabase.from("trainings").insert(payload);
    setBusy(false);
    if (result.error) { toast.error("Não foi possível salvar o treinamento. Verifique suas permissões."); return; }
    toast.success(editing ? "Treinamento atualizado." : "Treinamento criado.");
    setAdminOpen(false);
    await qc.invalidateQueries({ queryKey: ["trainings"] });
  }
  async function togglePublished(training: TrainingCard) {
    if (!isAdmin) return;
    const published = !training.published;
    const { error } = await supabase.from("trainings").update({ published }).eq("id", training.id);
    if (error) { toast.error("Não foi possível alterar a publicação do treinamento."); return; }
    toast.success(published ? "Treinamento publicado." : "Treinamento despublicado.");
    await qc.invalidateQueries({ queryKey: ["trainings"] });
  }
  const update = (key: keyof TrainingForm, value: string | number | boolean) => setForm((current) => ({ ...current, [key]: value }));
  const updateQuizQuestion = (index: number, patch: Partial<AdminQuizQuestion>) => setQuizQuestions((current) => current.map((question, i) => i === index ? { ...question, ...patch } : question));
  const moveQuizQuestion = (index: number, direction: -1 | 1) => setQuizQuestions((current) => { const target = index + direction; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target]!, next[index]!]; return next; });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Capacitação comercial" title="Universidade ICATRIX" description="Aprenda sobre o produto, conduza demonstrações e desenvolva uma venda consultiva." actions={isAdmin ? <Button onClick={newTraining}><Plus />Novo treinamento</Button> : undefined} />
      <div className="grid gap-4 sm:grid-cols-3">
        <SectionCard title="Treinamentos publicados"><p className="text-3xl font-bold">{trainings.data?.filter((t) => t.published).length ?? "—"}</p></SectionCard>
        <SectionCard title="Concluídos"><p className="text-3xl font-bold">{progress.data?.filter((p) => p.completed_at).length ?? "—"}</p></SectionCard>
        <SectionCard title="Em andamento"><p className="text-3xl font-bold">{progress.data?.filter((p) => !p.completed_at && p.progress_percent > 0).length ?? "—"}</p></SectionCard>
      </div>
      {active ? (
        <SectionCard title={active.title} description={active.description ?? ""}>
          {active.video_url && <TrainingVideo url={active.video_url} title={active.title} />}
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-foreground">{active.content}</div>
          {active.material_url && <a className="ml-4 mt-3 inline-block underline" href={active.material_url} target="_blank" rel="noreferrer">Acessar material complementar</a>}
          {active.quiz_questions.length > 0 && (
            <form className="mt-6 space-y-5" onSubmit={send}>
              <h3 className="font-semibold">Avaliação</h3>
              {active.quiz_questions.map((q, i) => (
                <fieldset key={i} className="space-y-2">
                  <legend className="font-medium">{i + 1}. {q.question}</legend>
                  {q.options.map((option, j) => (
                    <label key={j} className="flex gap-2 text-sm">
                      <input required type="radio" name={"q-" + i} checked={answers[i] === j} onChange={() => setAnswers((old) => { const next = [...old]; next[i] = j; return next; })} />
                      {option}
                    </label>
                  ))}
                </fieldset>
              ))}
              <div className="flex gap-2">
                <Button disabled={busy || answers.length !== active.quiz_questions.length}>{busy ? "Enviando…" : "Enviar respostas"}</Button>
                <Button type="button" variant="outline" onClick={() => setActive(null)}>Voltar</Button>
              </div>
            </form>
          )}
          <Button variant="outline" className="mt-4" onClick={() => setActive(null)}>Voltar aos cursos</Button>
        </SectionCard>
      ) : trainings.isLoading ? <p role="status">Carregando treinamentos…</p>
        : trainings.error ? <p role="alert" className="text-destructive">Não foi possível carregar os treinamentos. Tente novamente.</p>
          : trainings.data?.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {trainings.data.map((t) => {
                const p = progress.data?.find((x) => x.training_id === t.id);
                return (
                  <SectionCard key={t.id} title={t.title} description={t.description ?? ""} action={isAdmin ? <StatusBadge status={t.published ? "published" : "draft"} /> : <StatusBadge status={p?.completed_at ? "completed" : p ? "pending" : "new"} />}>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground"><BookOpen className="size-4" />{t.category} · {t.duration_minutes} min</div>
                    {!isAdmin && <><p className="mt-3 text-sm">Progresso: {p?.progress_percent ?? 0}% {p?.quiz_score != null && "· Nota " + p.quiz_score + "%"}</p>{p?.certificate_code && <p className="mt-1 text-xs">Certificado: {p.certificate_code}</p>}</>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {t.published && <Button disabled={busy} onClick={() => void openTraining(t)}>{busy ? "Carregando…" : "Abrir treinamento"}</Button>}
                      {isAdmin && <><Button size="sm" variant="outline" onClick={() => void editTraining(t)}><Pencil />Editar</Button><Button size="sm" variant="outline" onClick={() => void togglePublished(t)}><Power />{t.published ? "Despublicar" : "Publicar"}</Button></>}
                    </div>
                  </SectionCard>
                );
              })}
            </div>
          ) : <EmptyState title="Nenhum treinamento publicado" description={isAdmin ? "Cadastre um treinamento e publique-o para disponibilizar aos parceiros." : "Os treinamentos serão exibidos aqui quando forem publicados pela administração."} />}
      <Dialog open={adminOpen} onOpenChange={setAdminOpen}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing ? "Editar treinamento" : "Novo treinamento"}</DialogTitle><DialogDescription>Gerencie o conteúdo, os links e a disponibilidade do treinamento.</DialogDescription></DialogHeader>
        <form onSubmit={saveTraining} className="grid gap-4">
          <label className="grid gap-1 text-sm font-medium">Título<Input required maxLength={160} value={form.title} onChange={(e) => update("title", e.target.value)} /></label>
          <label className="grid gap-1 text-sm font-medium">Descrição<Textarea maxLength={1000} value={form.description} onChange={(e) => update("description", e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Categoria<Input required maxLength={80} value={form.category} onChange={(e) => update("category", e.target.value)} /></label><label className="grid gap-1 text-sm font-medium">Duração (minutos)<Input type="number" min={1} max={1440} required value={form.duration_minutes} onChange={(e) => update("duration_minutes", Number(e.target.value))} /></label></div>
          <label className="grid gap-1 text-sm font-medium">URL do vídeo<Input type="url" value={form.video_url} onChange={(e) => update("video_url", e.target.value)} placeholder="https://" /><span className="text-xs text-muted-foreground">Vídeos privados usam storage://partner-materials/ seguido do caminho do arquivo. Preserve esse endereço ao editar a aula.</span></label>
          <label className="grid gap-1 text-sm font-medium">Conteúdo do treinamento<Textarea required rows={7} maxLength={50000} value={form.content} onChange={(e) => update("content", e.target.value)} /></label>
          <label className="grid gap-1 text-sm font-medium">URL do material complementar<Input type="url" value={form.material_url} onChange={(e) => update("material_url", e.target.value)} placeholder="https://" /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-medium">Nota mínima (0 a 100)<Input type="number" min={0} max={100} required value={form.passing_score} onChange={(e) => update("passing_score", Number(e.target.value))} /></label><label className="grid gap-1 text-sm font-medium">Ordem de exibição<Input type="number" min={0} required value={form.sort_order} onChange={(e) => update("sort_order", Number(e.target.value))} /></label></div>
          <section className="space-y-3 rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Perguntas da prova</h3><p className="text-xs text-muted-foreground">Adicione de 2 a 6 opções por pergunta e marque a resposta correta.</p></div><Button type="button" size="sm" variant="outline" disabled={quizQuestions.length >= 30} onClick={() => setQuizQuestions((current) => [...current, { question: "", options: ["", ""], correct_index: 0 }])}><Plus className="size-4" />Adicionar pergunta</Button></div>{quizQuestions.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma pergunta cadastrada. O treinamento ficará sem prova até adicionar perguntas.</p> : quizQuestions.map((question, index) => <article key={index} className="space-y-3 rounded-md border p-3"><div className="flex items-center justify-between"><strong className="text-sm">Pergunta {index + 1}</strong><div className="flex gap-1"><Button type="button" size="icon" variant="ghost" aria-label="Mover pergunta para cima" disabled={index === 0} onClick={() => moveQuizQuestion(index, -1)}><ArrowUp className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label="Mover pergunta para baixo" disabled={index === quizQuestions.length - 1} onClick={() => moveQuizQuestion(index, 1)}><ArrowDown className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label="Remover pergunta" onClick={() => setQuizQuestions((current) => current.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button></div></div><label className="grid gap-1 text-sm font-medium">Enunciado<Textarea value={question.question} maxLength={1000} onChange={(event) => updateQuizQuestion(index, { question: event.target.value })} placeholder="Digite a pergunta" /></label><div className="space-y-2">{question.options.map((option, optionIndex) => <div key={optionIndex} className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center"><Input value={option} maxLength={300} aria-label={`Opção ${optionIndex + 1} da pergunta ${index + 1}`} onChange={(event) => updateQuizQuestion(index, { options: question.options.map((value, i) => i === optionIndex ? event.target.value : value) })} placeholder={`Opção ${optionIndex + 1}`} /><label className="flex items-center gap-2 text-xs"><input type="radio" name={`correct-${index}`} checked={question.correct_index === optionIndex} onChange={() => updateQuizQuestion(index, { correct_index: optionIndex })} />Resposta correta</label><Button type="button" size="sm" variant="ghost" disabled={question.options.length <= 2} onClick={() => updateQuizQuestion(index, { options: question.options.filter((_, i) => i !== optionIndex), correct_index: question.correct_index === optionIndex ? 0 : question.correct_index > optionIndex ? question.correct_index - 1 : question.correct_index })}>Remover opção</Button></div>)}</div><Button type="button" size="sm" variant="outline" disabled={question.options.length >= 6} onClick={() => updateQuizQuestion(index, { options: [...question.options, ""] })}><Plus className="size-4" />Adicionar opção</Button></article>)}</section><label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={form.published} onCheckedChange={(checked) => update("published", checked === true)} />Publicar para os parceiros</label>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setAdminOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar treinamento"}</Button></DialogFooter>
        </form>
      </DialogContent></Dialog>
    </div>
  );
}
