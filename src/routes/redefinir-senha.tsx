import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/format";

const title = "Definir nova senha — ICATRIX PARTNERS";
export const Route = createFileRoute("/redefinir-senha")({ head: () => ({ meta: [{ title }, { name: "description", content: "Defina uma nova senha para o portal." }, { property: "og:title", content: title }, { property: "og:description", content: "Defina uma nova senha para o portal." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: ResetPage });

function ResetPage() {
  const navigate = useNavigate();
  const [valid, setValid] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => { setValid(window.location.hash.includes("type=recovery")); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget); const password = String(data.get("password")); const confirmation = String(data.get("confirmation"));
    if (password.length < 8 || password !== confirmation) { toast.error("Use ao menos 8 caracteres e confirme a mesma senha"); return; }
    setLoading(true); const { error } = await supabase.auth.updateUser({ password }); setLoading(false);
    if (error) { toast.error(getErrorMessage(error)); return; }
    toast.success("Senha atualizada com segurança"); await navigate({ to: "/painel" });
  }
  return <AuthLayout title="Crie uma nova senha" description="A nova senha será usada nos próximos acessos ao portal." footer={<Link to="/entrar" className="font-semibold text-foreground underline">Voltar para o acesso</Link>}>{valid ? <form onSubmit={(event) => void submit(event)} className="grid gap-4"><div className="grid gap-2"><Label htmlFor="password">Nova senha</Label><Input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="h-11" /></div><div className="grid gap-2"><Label htmlFor="confirmation">Confirmar nova senha</Label><Input id="confirmation" name="confirmation" type="password" minLength={8} required autoComplete="new-password" className="h-11" /></div><Button type="submit" disabled={loading} className="h-11">{loading ? "Salvando…" : "Salvar nova senha"}</Button></form> : <div className="rounded-xl bg-warning p-5 text-sm leading-6 text-warning-foreground"><strong>Link inválido ou incompleto.</strong><p className="mt-1">Solicite uma nova recuperação para receber um link válido.</p><Button asChild variant="outline" className="mt-4"><Link to="/recuperar-senha">Solicitar novo link</Link></Button></div>}</AuthLayout>;
}
