import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { queryOptions, useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { PublicFooter } from "@/components/public/public-footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { beginReferral, getReferralPartner, submitReferredLead } from "@/lib/referral.functions";
import { referralCodeSchema, referredLeadSchema } from "@/lib/referral";
import { z } from "zod";

const partnerOptions = (code: string) => queryOptions({ queryKey: ["public-referral", code], queryFn: async () => {
  if (!referralCodeSchema.safeParse(code).success) throw notFound();
  const partner = await getReferralPartner({ data: { code } });
  if (!partner) throw notFound();
  return partner;
} });
const title = "Conheça o ICATRIX — indicação de parceiro";
const description = "Converse com um parceiro independente e descubra o ICATRIX para o seu estabelecimento.";
export const Route = createFileRoute("/indicacao/$code")({
  validateSearch: z.object({ campanha: z.string().optional() }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(partnerOptions(params.code)),
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  notFoundComponent: () => <main className="grid min-h-screen place-items-center bg-secondary p-6"><div className="max-w-md text-center"><h1 className="font-display text-3xl font-bold">Indicação indisponível</h1><p className="my-4 text-muted-foreground">Este link não existe ou o parceiro não está ativo.</p><Button asChild><Link to="/">Voltar ao início</Link></Button></div></main>,
  errorComponent: ({ reset }) => <ReferralError reset={reset} />,
  component: ReferralPage,
});
function ReferralError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return <main className="grid min-h-screen place-items-center p-6"><div className="text-center"><h1 className="text-2xl font-bold">Não foi possível carregar a indicação</h1><Button className="mt-5" onClick={async () => { await router.invalidate(); reset(); }}>Tentar novamente</Button></div></main>;
}
function ReferralPage() {
  const { code } = Route.useParams();
  const { campanha } = Route.useSearch();
  const { data: partner } = useSuspenseQuery(partnerOptions(code));
  const start = useServerFn(beginReferral);
  const submit = useServerFn(submitReferredLead);
  const [ready, setReady] = useState(false);
  const [visitError, setVisitError] = useState("");
  const [formError, setFormError] = useState("");
  const [consent, setConsent] = useState(false);
  const started = useRef("");
  const register = async () => { setVisitError(""); setReady(false); try { await start({ data: { code, campaign: (campanha ?? "").slice(0, 60) } }); setReady(true); } catch { setVisitError("Não foi possível registrar sua indicação. Tente novamente."); } };
  useEffect(() => { if (started.current !== code) { started.current = code; void register(); } }, [code]);
  const mutation = useMutation({ mutationFn: submit });
  return <><header className="border-b bg-hero px-5 py-6"><div className="mx-auto flex max-w-6xl items-center justify-between"><Link to="/" aria-label="ICATRIX PARTNERS — início"><Brand inverse /></Link><span className="text-xs text-hero-muted">Indicação de parceiro</span></div></header><main className="bg-secondary/40 px-5 py-12 sm:py-20"><div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-2 lg:gap-16"><section><p className="text-xs font-bold uppercase tracking-widest text-info-foreground">Seu negócio, mais conectado</p><h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Conheça o ICATRIX com acompanhamento próximo.</h1><p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground">Conte um pouco sobre seu estabelecimento. Um parceiro poderá entrar em contato para apresentar a solução e esclarecer suas dúvidas.</p><div className="mt-8 rounded-2xl border bg-card p-6 shadow-card"><p className="text-xs uppercase tracking-wider text-muted-foreground">Parceiro que compartilhou este link</p><h2 className="mt-2 font-display text-xl font-bold">{partner.full_name}</h2><p className="mt-1 text-sm text-muted-foreground">{[partner.city, partner.state].filter(Boolean).join(" · ")}</p><p className="mt-4 text-xs leading-5 text-muted-foreground">Parceiro independente. Pode receber comissão por vendas elegíveis. A primeira indicação válida é preservada por até 60 dias.</p></div><p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 size-5 shrink-0" />Seus dados são usados para atender sua solicitação comercial, conforme a política de privacidade.</p></section><section className="rounded-2xl border bg-card p-6 shadow-soft sm:p-8">{mutation.isSuccess ? <div className="grid min-h-96 content-center text-center"><CheckCircle2 className="mx-auto size-14 text-success-foreground" /><h2 className="mt-5 font-display text-2xl font-bold">Solicitação recebida</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">Obrigado pelo interesse. Seus dados foram encaminhados para acompanhamento comercial.</p><Button asChild className="mt-6"><a href={`https://icatrix.com/registar?ref=${encodeURIComponent(code)}`}>Acessar o ICATRIX e criar minha conta</a></Button><Button asChild variant="outline" className="mt-3"><Link to="/">Conhecer o programa</Link></Button></div> : <><h2 className="font-display text-2xl font-bold">Quero conhecer a solução</h2><p className="mt-2 text-sm text-muted-foreground">Preencha os dados para solicitar contato.</p><form className="mt-6 grid gap-4" onSubmit={(event) => { event.preventDefault(); setFormError(""); const form = new FormData(event.currentTarget); const parsed = referredLeadSchema.safeParse({ code, business: form.get("business"), contact: form.get("contact"), email: form.get("email"), phone: form.get("phone"), consent }); if (!parsed.success) { setFormError(parsed.error.issues[0]?.message ?? "Revise os dados"); return; } mutation.mutate({ data: parsed.data }); }}>
  <label className="grid gap-2 text-sm font-medium">Estabelecimento<Input name="business" required minLength={2} maxLength={160} autoComplete="organization" /></label>
  <label className="grid gap-2 text-sm font-medium">Seu nome<Input name="contact" required minLength={2} maxLength={160} autoComplete="name" /></label>
  <label className="grid gap-2 text-sm font-medium">E-mail<Input name="email" type="email" required maxLength={255} autoComplete="email" /></label>
  <label className="grid gap-2 text-sm font-medium">Telefone ou WhatsApp<Input name="phone" type="tel" required minLength={8} maxLength={40} autoComplete="tel" /></label>
  <label className="mt-1 flex items-start gap-3 text-xs leading-5"><Checkbox checked={consent} onCheckedChange={(value) => setConsent(value === true)} aria-label="Autorizo o contato comercial" /><span>Autorizo o contato comercial solicitado e li a <Link to="/privacidade" className="font-semibold underline">Política de Privacidade</Link>.</span></label>
  {visitError && <div role="alert" className="text-sm text-destructive">{visitError}<Button type="button" variant="link" onClick={() => void register()}>Registrar novamente</Button></div>}
  {(formError || mutation.error) && <p role="alert" className="text-sm text-destructive">{formError || mutation.error?.message}</p>}
  <Button type="submit" disabled={!ready || !consent || mutation.isPending}>{mutation.isPending ? "Enviando…" : "Solicitar contato"}<ArrowRight /></Button>
  <p className="text-center text-xs text-muted-foreground">Sem cobrança e sem compromisso de contratação.</p>
  </form></>}</section></div></main><PublicFooter /></>;
}
