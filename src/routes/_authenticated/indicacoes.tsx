import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, ExternalLink, Link2, UsersRound, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { buildReferralLink } from "@/lib/referral";
import { downloadBlob } from "@/lib/download";
import { formatDate } from "@/lib/format";
import { PageHeader, SectionCard, EmptyState } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { z } from "zod";

const leadsOptions = (userId: string, page: number) => queryOptions({ queryKey: ["referred-clients", userId, page], queryFn: async () => {
  const result = await supabase.from("referred_clients").select("id,business_name,contact_name,email,phone,created_at,attribution_status", { count: "exact" }).eq("partner_id", userId).order("created_at", { ascending: false }).order("id").range((page - 1) * 20, page * 20 - 1);
  if (result.error) throw new Error("Não foi possível carregar seus interessados");
  return { leads: result.data ?? [], count: result.count ?? 0 };
} });
const title = "Indicações — ICATRIX PARTNERS";
const description = "Compartilhe seu link e QR Code e acompanhe os interessados vinculados à sua indicação.";
export const Route = createFileRoute("/_authenticated/indicacoes")({
  validateSearch: z.object({ page: z.coerce.number().default(1).catch(1) }),
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: IndicationsPage,
});
function IndicationsPage() {
  const { profile, user } = useAuth();
  const [campaign, setCampaign] = useState("");
  const { page: rawPage } = Route.useSearch();
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const navigate = Route.useNavigate();
  const { data, error } = useSuspenseQuery(leadsOptions(user?.id ?? "", page));
  const svg = useRef<HTMLDivElement>(null);
  const code = profile?.referral_code ?? "";
  const link = buildReferralLink(code, campaign);
  const downloadQR = () => {
    const element = svg.current?.querySelector("svg");
    if (!element) return;
    downloadBlob(new Blob([new XMLSerializer().serializeToString(element)], { type: "image/svg+xml" }), `icatrix-indicacao-${code}.svg`);
  };
  return <><PageHeader eyebrow="Seu canal comercial" title="Links e indicações" description={description} /><div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]"><SectionCard title="Seu link de indicação" description="Compartilhe com estabelecimentos interessados em conhecer o ICATRIX."><label className="grid gap-2 text-sm font-medium">Identificador da campanha (opcional)<Input value={campaign} onChange={(event) => setCampaign(event.target.value)} maxLength={60} placeholder="Ex.: visitas-dezembro" /></label><label className="mt-5 grid gap-2 text-sm font-medium">Link para compartilhar<Input readOnly value={link} className="font-mono text-xs" /></label><div className="mt-4 flex flex-wrap gap-2"><Button onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success("Link copiado"); } catch { toast.error("Não foi possível copiar. Selecione o link acima."); } }}><Copy />Copiar link</Button><Button variant="outline" onClick={() => { const message = `Conheça o ICATRIX, uma plataforma para organizar e desenvolver seu negócio. Acesse pelo meu link de indicação: ${buildReferralLink(code, campaign)}`; window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer"); }}><MessageCircle />Compartilhar no WhatsApp</Button><Button variant="outline" asChild><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink />Abrir página pública</a></Button></div><div className="mt-6 rounded-xl bg-accent p-4 text-sm leading-6 text-accent-foreground"><Link2 className="mb-2 size-5" />A primeira indicação válida é preservada por até 60 dias. Um cliente já vinculado não é transferido para outro parceiro.</div></SectionCard><SectionCard title="Seu QR Code" description="Use em apresentações, visitas e materiais comerciais."><div className="flex flex-col items-center gap-5"><div ref={svg} className="rounded-xl border bg-white p-5"><QRCodeSVG value={link} size={180} marginSize={2} title="QR Code do seu link de indicação" /></div><Button variant="outline" onClick={downloadQR}><Download />Baixar QR Code</Button><p className="text-center text-xs text-muted-foreground">Arquivo SVG, pronto para impressão e compartilhamento.</p></div></SectionCard></div><div className="mt-7"><SectionCard title="Interessados indicados" description={`${data.count} registros vinculados à sua conta. O envio do formulário não representa uma venda ou comissão.`}>{error ? <p role="alert">Não foi possível carregar os registros.</p> : data.leads.length === 0 ? <EmptyState title="Ainda não há interessados" description="Quando alguém enviar seus dados pelo link, você poderá acompanhar o contato aqui." /> : <div className="grid gap-3">{data.leads.map((lead) => <article key={lead.id} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><h3 className="flex items-center gap-2 font-semibold"><UsersRound className="size-4 shrink-0 text-info-foreground" /><span className="truncate">{lead.business_name}</span></h3><p className="mt-2 text-sm text-muted-foreground">{lead.contact_name || "Contato não informado"}</p><p className="mt-1 break-all text-sm">{lead.email}</p><p className="mt-1 text-sm">{lead.phone}</p></div><div className="text-xs text-muted-foreground"><p>{formatDate(lead.created_at)}</p><p className="mt-2">Indicação registrada</p></div></article>)}</div>}<div className="mt-5 flex items-center justify-between gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => void navigate({ search: { page: page - 1 } })}>Anterior</Button><span className="text-xs text-muted-foreground">Página {page}</span><Button variant="outline" disabled={page * 20 >= data.count} onClick={() => void navigate({ search: { page: page + 1 } })}>Próxima</Button></div></SectionCard></div></>;
}
