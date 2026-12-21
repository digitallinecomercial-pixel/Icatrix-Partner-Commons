import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { label } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description: string; actions?: ReactNode }) {
  return <div className="mb-7 grid grid-cols-[minmax(0,1fr)] gap-4 sm:flex sm:items-end sm:justify-between"><div className="min-w-0">{eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-info-foreground">{eyebrow}</p>}<h1 className="font-display text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p></div>{actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}</div>;
}

export function MetricCard({ title, value, helper, icon, trend }: { title: string; value: string | number; helper?: string; icon: ReactNode; trend?: "up" | "down" }) {
  return <Card className="border-border/80 shadow-card"><CardContent className="p-5"><div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-muted-foreground">{title}</p><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">{icon}</span></div><div className="mt-4 flex items-end gap-2"><strong className="font-display text-3xl font-extrabold tracking-[-0.04em]">{value}</strong>{trend && <span className="mb-1 text-success-foreground">{trend === "up" ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}</span>}</div>{helper && <p className="mt-1 text-xs leading-5 text-muted-foreground">{helper}</p>}</CardContent></Card>;
}

export function StatusBadge({ status }: { status: string }) {
  const positive = ["approved", "paid", "active", "conversao", "processed"].includes(status);
  const negative = ["rejected", "blocked", "reversed", "failed", "perdido", "past_due"].includes(status);
  return <Badge variant="secondary" className={cn("border-0 font-medium", positive && "bg-success text-success-foreground", negative && "bg-destructive/10 text-destructive", !positive && !negative && "bg-warning text-warning-foreground")}>{label(status)}</Badge>;
}

export function EmptyState({ title = "Nenhum registro por aqui", description, action }: { title?: string; description: string; action?: ReactNode }) {
  return <div className="grid min-h-56 place-items-center rounded-xl border border-dashed bg-card p-8 text-center"><div><span className="mx-auto grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground"><Inbox /></span><h3 className="mt-4 font-display text-lg font-bold">{title}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>{action && <div className="mt-5">{action}</div>}</div></div>;
}

export function SectionCard({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <Card className={cn("shadow-card", className)}><div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-display text-base font-bold">{title}</h2>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>{action}</div><CardContent className="p-5">{children}</CardContent></Card>;
}

export function LoadingScreen() {
  return <div className="grid min-h-screen place-items-center bg-background"><div className="text-center"><span className="mx-auto block size-9 animate-spin rounded-full border-2 border-border border-t-primary" /><p className="mt-4 text-sm text-muted-foreground">Preparando seu ambiente…</p></div></div>;
}
