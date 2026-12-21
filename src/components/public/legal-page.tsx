import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { PublicFooter } from "@/components/public/public-footer";

export type LegalSection = { title: string; content: ReactNode };

export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: string; sections: LegalSection[] }) {
  return <div className="min-h-screen"><header className="border-b bg-card"><div className="mx-auto flex h-20 max-w-5xl items-center justify-between px-5"><Link to="/"><Brand /></Link><ButtonBack /></div></header><main className="mx-auto max-w-4xl px-5 py-12 sm:py-16"><p className="text-xs font-bold uppercase tracking-[0.18em] text-info-foreground">Transparência e conformidade</p><h1 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.04em]">{title}</h1><p className="mt-3 text-sm text-muted-foreground">Versão vigente desde {updated}.</p><p className="mt-6 text-base leading-7 text-muted-foreground">{intro}</p><div className="mt-10 grid gap-9">{sections.map((section, index) => <section key={section.title}><h2 className="font-display text-xl font-bold">{index + 1}. {section.title}</h2><div className="mt-3 text-sm leading-7 text-muted-foreground">{section.content}</div></section>)}</div></main><PublicFooter /></div>;
}

function ButtonBack() {
  return <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Voltar</Link>;
}
