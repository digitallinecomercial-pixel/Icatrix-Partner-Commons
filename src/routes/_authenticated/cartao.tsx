import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Maximize2, MapPin, MessageCircle, Phone, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { buildReferralLink, referralCodeSchema } from "@/lib/referral";
import { whatsappLink } from "@/lib/leadership";
import { formatCurrency } from "@/lib/format";
import { Brand } from "@/components/brand";
import { PageHeader, SectionCard } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const title = "Cartão de rua — ICATRIX PARTNERS";
const description = "Seu cartão digital para mostrar ao dono do comércio: QR Code, código de indicação e envio do link pelo WhatsApp.";

export const Route = createFileRoute("/_authenticated/cartao")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StreetCardPage,
});

async function copy(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
  } catch {
    toast.error("Não foi possível copiar. Tente novamente.");
  }
}

function StreetCardPage() {
  const { profile } = useAuth();
  const [presenting, setPresenting] = useState(false);
  const [clientPhone, setClientPhone] = useState("");

  const plans = useQuery({
    queryKey: ["street-card-plans"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans").select("code,name,price_cents,currency").eq("active", true).order("price_cents");
      if (error) throw new Error("Não foi possível carregar os planos");
      return data ?? [];
    },
  });

  const parsedCode = referralCodeSchema.safeParse(profile?.referral_code ?? "");
  if (!parsedCode.success) {
    return <>
      <PageHeader eyebrow="Venda presencial" title="Cartão de rua" description={description} />
      <p role="alert" className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Seu código de indicação ainda não está disponível. Atualize a página ou fale com a administração.</p>
    </>;
  }

  const code = parsedCode.data;
  const link = buildReferralLink(code);
  const name = profile?.full_name?.trim() || "Parceiro ICATRIX";
  const place = [profile?.city, profile?.state].filter(Boolean).join(" · ");
  const myWhatsapp = profile?.whatsapp || profile?.phone || "";
  const message = `Olá! Aqui é ${name}, parceiro comercial independente do ICATRIX. Conforme conversamos, segue o link para conhecer e fazer o cadastro do seu negócio: ${link}`;
  const clientDigits = clientPhone.replace(/\D/g, "");
  const clientLink = whatsappLink(clientPhone, message);

  const sendToClient = () => {
    if (clientDigits.length > 0 && !clientLink) {
      toast.error("Confira o WhatsApp do cliente: informe o DDD e o número.");
      return;
    }
    window.open(clientLink ?? `https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  const share = async () => {
    if (typeof navigator.share !== "function") {
      await copy(link, "Link copiado");
      return;
    }
    try {
      await navigator.share({ title: "ICATRIX", text: message });
    } catch {
      // O parceiro fechou a janela de compartilhamento.
    }
  };

  return <>
    <PageHeader eyebrow="Venda presencial" title="Cartão de rua" description={description} />
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
      <section aria-label="Seu cartão digital" className="overflow-hidden rounded-3xl bg-hero text-hero-foreground shadow-soft">
        <div className="p-6">
          <Brand inverse />
          <p className="mt-7 text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Parceiro comercial independente</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight break-words">{name}</h2>
          <div className="mt-3 grid gap-1.5 text-sm text-hero-muted">
            {place && <p className="flex items-center gap-2"><MapPin className="size-4 shrink-0" />{place}</p>}
            {myWhatsapp
              ? <p className="flex items-center gap-2"><Phone className="size-4 shrink-0" />{myWhatsapp}</p>
              : <p><Link to="/perfil" className="font-semibold text-brand underline">Adicione seu WhatsApp no perfil</Link> para aparecer aqui.</p>}
          </div>
        </div>
        <div className="mx-6 grid place-items-center rounded-2xl bg-white p-5">
          <QRCodeSVG value={link} size={220} marginSize={1} title="QR Code do seu link de indicação" className="h-auto w-full max-w-[220px]" />
          <p className="mt-3 text-center text-xs font-medium text-muted-foreground">Aponte a câmera do celular para conhecer o ICATRIX</p>
        </div>
        <div className="p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-hero-muted">Código de indicação</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-[0.08em]" data-testid="street-card-code">{code}</p>
          {plans.data && plans.data.length > 0 && <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-5">
            {plans.data.map((plan) => <div key={plan.code}>
              <p className="text-xs text-hero-muted">Plano {plan.name}</p>
              <p className="font-display text-lg font-extrabold">{formatCurrency(plan.price_cents, plan.currency)}<span className="text-xs font-medium text-hero-muted">/mês</span></p>
            </div>)}
          </div>}
        </div>
      </section>

      <div className="grid gap-6">
        <SectionCard title="Mostrar para o cliente" description="Abre o QR Code grande, para o dono do comércio apontar a câmera.">
          <Button size="lg" className="w-full sm:w-auto" onClick={() => setPresenting(true)}><Maximize2 />Mostrar QR Code em tela cheia</Button>
        </SectionCard>

        <SectionCard title="Enviar o link pelo WhatsApp" description="Digite o WhatsApp do cliente e envie o seu link na hora. Se deixar em branco, você escolhe o contato no WhatsApp.">
          <label className="grid gap-2 text-sm font-medium">WhatsApp do cliente (com DDD)
            <Input type="tel" inputMode="tel" autoComplete="off" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} maxLength={20} placeholder="(67) 99999-9999" />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={sendToClient}><MessageCircle />Enviar pelo WhatsApp</Button>
            <Button variant="outline" onClick={() => void share()}><Share2 />Compartilhar</Button>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">Envie somente para quem pediu o contato. O número digitado não fica salvo no portal.</p>
        </SectionCard>

        <SectionCard title="Copiar" description="Para colar em mensagens, redes sociais ou anotar no folheto.">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void copy(link, "Link copiado")}><Copy />Copiar link</Button>
            <Button variant="outline" onClick={() => void copy(code, "Código copiado")}><Copy />Copiar código</Button>
          </div>
          <p className="mt-4 break-all rounded-lg bg-muted p-3 font-mono text-xs">{link}</p>
        </SectionCard>
      </div>
    </div>

    <Dialog open={presenting} onOpenChange={setPresenting}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-center font-display text-xl font-extrabold">Conheça o ICATRIX</DialogTitle>
          <DialogDescription className="text-center text-muted-foreground">Aponte a câmera do celular para o QR Code</DialogDescription>
        </DialogHeader>
        <div className="grid place-items-center gap-4 rounded-2xl bg-white p-4 text-hero">
          <QRCodeSVG value={link} size={320} marginSize={2} title="QR Code grande do seu link de indicação" className="h-auto w-full max-w-[320px]" />
          <div className="text-center">
            <p className="text-sm font-semibold">{name}</p>
            <p className="font-mono text-lg font-bold tracking-[0.08em]">{code}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
