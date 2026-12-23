import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { submitTraining } from "@/lib/partner.functions";
import { withPendingMigrationRpc } from "@/lib/pending-migration-rpc";
import { PageHeader, SectionCard, EmptyState, StatusBadge } from "@/components/app/ui";
import { Button } from "@/components/ui/button";

type QuizQuestion = { question: string; options: string[] };
type Training = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  duration_minutes: number;
  video_url: string | null;
  content: string | null;
  material_url: string | null;
  quiz_questions: QuizQuestion[];
  passing_score: number;
  sort_order: number;
};
type TrainingCard = Omit<Training, "quiz_questions">;
type TrainingResult = { passed: boolean; score: number };

export const Route = createFileRoute("/_authenticated/universidade")({ component: Universidade });

function Universidade() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [active, setActive] = useState<Training | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const trainings = useQuery({
    queryKey: ["trainings"],
    queryFn: async (): Promise<TrainingCard[]> => {
      const { data, error } = await supabase
        .from("trainings")
        .select("id,slug,title,description,category,duration_minutes,video_url,content,material_url,passing_score,sort_order")
        .eq("published", true)
        .order("sort_order");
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
        : `Nota: ${(result as TrainingResult)?.score ?? 0}%. Revise o conteúdo e tente novamente.`);
      setActive(null);
      await qc.invalidateQueries({ queryKey: ["training-progress"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar a avaliação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Capacitação comercial" title="Universidade ICATRIX" description="Aprenda sobre o produto, conduza demonstrações e desenvolva uma venda consultiva." />
      <div className="grid gap-4 sm:grid-cols-3">
        <SectionCard title="Treinamentos publicados"><p className="text-3xl font-bold">{trainings.data?.length ?? "—"}</p></SectionCard>
        <SectionCard title="Concluídos"><p className="text-3xl font-bold">{progress.data?.filter(p => p.completed_at).length ?? "—"}</p></SectionCard>
        <SectionCard title="Em andamento"><p className="text-3xl font-bold">{progress.data?.filter(p => !p.completed_at && p.progress_percent > 0).length ?? "—"}</p></SectionCard>
      </div>
      {active ? (
        <SectionCard title={active.title} description={active.description ?? ""}>
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-foreground">{active.content}</div>
          {active.video_url && <a className="mt-3 inline-block underline" href={active.video_url} target="_blank" rel="noreferrer">Assistir à aula em vídeo</a>}
          {active.quiz_questions.length > 0 && (
            <form className="mt-6 space-y-5" onSubmit={send}>
              <h3 className="font-semibold">Avaliação</h3>
              {active.quiz_questions.map((q, i) => (
                <fieldset key={i} className="space-y-2">
                  <legend className="font-medium">{i + 1}. {q.question}</legend>
                  {q.options.map((option, j) => (
                    <label key={j} className="flex gap-2 text-sm">
                      <input required type="radio" name={`q-${i}`} checked={answers[i] === j} onChange={() => setAnswers(old => { const next = [...old]; next[i] = j; return next; })} />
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
      ) : trainings.isLoading ? <p>Carregando cursos…</p>
        : trainings.error ? <p role="alert" className="text-destructive">Não foi possível carregar os treinamentos.</p>
          : trainings.data?.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {trainings.data.map(t => {
                const p = progress.data?.find(x => x.training_id === t.id);
                return (
                  <SectionCard key={t.id} title={t.title} description={t.description ?? ""} action={<StatusBadge status={p?.completed_at ? "completed" : p ? "pending" : "new"} />}>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground"><BookOpen className="size-4" />{t.category} · {t.duration_minutes} min</div>
                    <p className="mt-3 text-sm">Progresso: {p?.progress_percent ?? 0}% {p?.quiz_score != null && `· Nota ${p.quiz_score}%`}</p>
                    {p?.certificate_code && <p className="mt-1 text-xs">Certificado: {p.certificate_code}</p>}
                    <Button className="mt-4" disabled={busy} onClick={() => void openTraining(t)}>{busy ? "Carregando…" : "Abrir treinamento"}</Button>
                  </SectionCard>
                );
              })}
            </div>
          ) : <EmptyState title="Nenhum treinamento publicado" description="Os treinamentos serão exibidos aqui quando forem publicados pela administração." />}
    </div>
  );
}
