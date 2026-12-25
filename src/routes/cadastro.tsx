import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { signUpSchema, type SignUpInput } from "@/lib/schemas";
import { getErrorMessage } from "@/lib/format";

const title = "Inscrição de parceiro — ICATRIX PARTNERS";
const description = "Cadastre-se para análise no programa comercial ICATRIX PARTNERS.";
export const Route = createFileRoute("/cadastro")({ validateSearch: z.object({ equipe: z.string().optional() }), head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: SignUpPage });

function SignUpPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { equipe } = Route.useSearch();
  const teamCode = equipe?.trim().toUpperCase() ?? "";
  const validTeamCode = /^EQ-[A-Z0-9]{8}$/.test(teamCode);
  const invite = useQuery({ queryKey: ["team-invite", teamCode], enabled: validTeamCode, queryFn: async () => { const { data, error } = await supabase.rpc("get_team_invite", { p_code: teamCode }); if (error) throw error; return data?.[0] ?? null; } });
  const form = useForm<SignUpInput>({ resolver: zodResolver(signUpSchema), defaultValues: { fullName: "", email: "", password: "", phone: "", whatsapp: "", city: "", state: "", country: "Brasil", experience: "", segments: "", workMode: "", terms: false, privacy: false } });
  async function submit(data: SignUpInput) {
    const { error } = await supabase.auth.signUp({ email: data.email, password: data.password, options: { emailRedirectTo: window.location.origin, data: { full_name: data.fullName, phone: data.phone, whatsapp: data.whatsapp, city: data.city, state: data.state, country: data.country, experience: data.experience ?? "", work_mode: data.workMode, segments: data.segments?.split(",").map((item) => item.trim()).filter(Boolean) ?? [], ...(validTeamCode ? { team_invite_code: teamCode } : {}) } } });
    if (error) { toast.error(getErrorMessage(error)); return; }
    setEmail(data.email); setSent(true);
  }
  if (sent) return <AuthLayout title="Confirme seu e-mail" description="Sua inscrição foi registrada e aguarda a confirmação do endereço informado."><div className="rounded-2xl border bg-success/50 p-6 text-center"><MailCheck className="mx-auto size-10 text-success-foreground" /><p className="mt-4 text-sm leading-6 text-muted-foreground">Enviamos um link para <strong className="text-foreground">{email}</strong>. Depois da confirmação, acesse o portal, registre o consentimento e acompanhe a análise administrativa.</p><Button asChild className="mt-5"><Link to="/entrar">Ir para o acesso</Link></Button></div></AuthLayout>;
  const error = (name: keyof SignUpInput) => form.formState.errors[name]?.message;
  return <AuthLayout title="Inscreva-se como parceiro" description="Preencha seus dados. A ativação depende de confirmação de e-mail e aprovação administrativa." footer={<>Já possui conta? <Link to="/entrar" className="font-semibold text-foreground underline">Entrar</Link></>}><form onSubmit={(event) => void form.handleSubmit(submit)(event)} className="grid gap-4">{invite.data ? <p className="rounded-xl border bg-success/50 p-4 text-sm leading-6">Você está entrando na equipe <strong>{invite.data.team_name}</strong>{invite.data.leader_name ? <>, liderada por <strong>{invite.data.leader_name}</strong></> : null}. Sua comissão de 30% é integral.</p> : validTeamCode && !invite.isLoading ? <p className="rounded-xl border bg-warning p-4 text-sm leading-6 text-warning-foreground">Este convite de equipe não está mais disponível. Você pode se cadastrar normalmente.</p> : null}<Field id="fullName" label="Nome completo" error={error("fullName")}><Input id="fullName" autoComplete="name" {...form.register("fullName")} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field id="email" label="E-mail" error={error("email")}><Input id="email" type="email" autoComplete="email" {...form.register("email")} /></Field><Field id="password" label="Senha" error={error("password")}><Input id="password" type="password" autoComplete="new-password" {...form.register("password")} /></Field></div><div className="grid gap-4 sm:grid-cols-2"><Field id="phone" label="Telefone" error={error("phone")}><Input id="phone" autoComplete="tel" {...form.register("phone")} /></Field><Field id="whatsapp" label="WhatsApp" error={error("whatsapp")}><Input id="whatsapp" {...form.register("whatsapp")} /></Field></div><div className="grid gap-4 sm:grid-cols-3"><Field id="city" label="Cidade" error={error("city")}><Input id="city" {...form.register("city")} /></Field><Field id="state" label="Estado" error={error("state")}><Input id="state" {...form.register("state")} /></Field><Field id="country" label="País" error={error("country")}><Input id="country" {...form.register("country")} /></Field></div><div className="grid gap-2"><Label>Forma de atuação</Label><Select value={form.watch("workMode")} onValueChange={(value) => form.setValue("workMode", value, { shouldValidate: true })}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent><SelectItem value="individual">Venda individual</SelectItem><SelectItem value="representante">Representação comercial</SelectItem><SelectItem value="lideranca">Quero formar equipe (liberado com 10 clientes ativos)</SelectItem></SelectContent></Select>{error("workMode") && <p className="text-xs text-destructive">{error("workMode")}</p>}</div><Field id="segments" label="Segmentos de interesse (separados por vírgula)" error={error("segments")}><Input id="segments" placeholder="Clínicas, restaurantes, educação" {...form.register("segments")} /></Field><Field id="experience" label="Experiência comercial (opcional)" error={error("experience")}><Textarea id="experience" rows={3} {...form.register("experience")} /></Field><label className="flex items-start gap-3 text-xs leading-5 text-muted-foreground"><Checkbox checked={form.watch("terms")} onCheckedChange={(value) => form.setValue("terms", value === true, { shouldValidate: true })} className="mt-0.5" /><span>Li e aceito os <Link to="/programa" className="font-semibold text-foreground underline">Termos do Programa</Link> e os <Link to="/termos" className="font-semibold text-foreground underline">Termos de Uso</Link>.</span></label>{error("terms") && <p className="text-xs text-destructive">{error("terms")}</p>}<label className="flex items-start gap-3 text-xs leading-5 text-muted-foreground"><Checkbox checked={form.watch("privacy")} onCheckedChange={(value) => form.setValue("privacy", value === true, { shouldValidate: true })} className="mt-0.5" /><span>Li e estou ciente da <Link to="/privacidade" className="font-semibold text-foreground underline">Política de Privacidade</Link>.</span></label>{error("privacy") && <p className="text-xs text-destructive">{error("privacy")}</p>}<Button type="submit" size="lg" disabled={form.formState.isSubmitting} className="h-11">{form.formState.isSubmitting ? "Enviando inscrição…" : "Enviar para análise"}</Button></form></AuthLayout>;
}

function Field({ id, label, error, children }: { id: string; label: string; error: string | undefined; children: React.ReactNode }) {
  return <div className="grid gap-2"><Label htmlFor={id}>{label}</Label>{children}{error && <p className="text-xs text-destructive">{error}</p>}</div>;
}
