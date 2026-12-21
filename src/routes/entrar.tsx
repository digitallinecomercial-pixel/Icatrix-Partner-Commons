import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/auth-layout";
import { SocialAuth } from "@/components/auth/social-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/format";

const title = "Entrar — ICATRIX PARTNERS";
export const Route = createFileRoute("/entrar")({ head: () => ({ meta: [{ title }, { name: "description", content: "Acesse seu portal comercial ICATRIX PARTNERS." }, { property: "og:title", content: title }, { property: "og:description", content: "Acesse seu portal comercial ICATRIX PARTNERS." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: LoginPage });

function LoginPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(values);
    if (!parsed.success) { toast.error("Informe e-mail e senha válidos"); return; }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setLoading(false);
    if (error) { toast.error(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos" : getErrorMessage(error)); return; }
    toast.success("Acesso realizado");
    await navigate({ to: "/painel" });
  }
  return <AuthLayout title="Bem-vindo de volta" description="Entre para acompanhar suas oportunidades, resultados e comissões." footer={<>Ainda não faz parte? <Link to="/cadastro" className="font-semibold text-foreground underline">Inscreva-se como parceiro</Link></>}><SocialAuth /><div className="my-6 flex items-center gap-3"><span className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">ou use seu e-mail</span><span className="h-px flex-1 bg-border" /></div><form onSubmit={(event) => void submit(event)} className="grid gap-4"><div className="grid gap-2"><Label htmlFor="email">E-mail</Label><Input id="email" name="email" type="email" autoComplete="email" required placeholder="voce@empresa.com" className="h-11" /></div><div className="grid gap-2"><div className="flex items-center justify-between"><Label htmlFor="password">Senha</Label><Link to="/recuperar-senha" className="text-xs font-medium text-info-foreground hover:underline">Esqueci minha senha</Link></div><Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" /></div><Button type="submit" size="lg" disabled={loading} className="mt-2 h-11 w-full">{loading ? "Entrando…" : "Entrar no portal"}</Button></form></AuthLayout>;
}
