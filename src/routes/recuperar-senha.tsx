import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/format";

const title = "Recuperar senha — ICATRIX PARTNERS";
export const Route = createFileRoute("/recuperar-senha")({ head: () => ({ meta: [{ title }, { name: "description", content: "Recupere seu acesso ao ICATRIX PARTNERS." }, { property: "og:title", content: title }, { property: "og:description", content: "Recupere seu acesso ao ICATRIX PARTNERS." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: RecoveryPage });

function RecoveryPage() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true);
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/redefinir-senha` });
    setLoading(false);
    if (error) { toast.error(getErrorMessage(error)); return; }
    setSent(true);
  }
  return <AuthLayout title="Recuperar acesso" description="Informe seu e-mail. Se houver uma conta, enviaremos as instruções para criar uma nova senha." footer={<Link to="/entrar" className="font-semibold text-foreground underline">Voltar para o acesso</Link>}>{sent ? <div className="rounded-xl bg-success p-5 text-sm leading-6 text-success-foreground"><strong>Verifique seu e-mail.</strong><p className="mt-1">O link de recuperação tem validade limitada. Confira também a pasta de spam.</p></div> : <form onSubmit={(event) => void submit(event)} className="grid gap-4"><div className="grid gap-2"><Label htmlFor="email">E-mail cadastrado</Label><Input id="email" name="email" type="email" required autoComplete="email" className="h-11" /></div><Button type="submit" disabled={loading} className="h-11">{loading ? "Enviando…" : "Enviar link de recuperação"}</Button></form>}</AuthLayout>;
}
