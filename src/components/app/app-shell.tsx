import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link, Navigate, useLocation } from "@tanstack/react-router";
import { toast } from "sonner";
import { BarChart3, BookOpen, CheckCircle2, ChevronRight, CircleDollarSign, FileText, FolderDown, LayoutDashboard, LogOut, Menu, Megaphone, Network, QrCode, Settings2, ShieldCheck, UserRound, UsersRound, XCircle, Clock3 } from "lucide-react";
import { Brand } from "@/components/brand";
import { useAuth } from "@/lib/auth";
import { cn, } from "@/lib/utils";
import { initials } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { LoadingScreen } from "@/components/app/ui";

const navigation = [
  { to: "/painel", label: "Visão geral", icon: LayoutDashboard },
  { to: "/indicacoes", label: "Links e indicações", icon: Network },
  { to: "/cartao", label: "Cartão de rua", icon: QrCode },
  { to: "/crm", label: "CRM comercial", icon: UsersRound },
  { to: "/financeiro", label: "Financeiro", icon: CircleDollarSign },
  { to: "/perfil", label: "Meu perfil", icon: UserRound },
  { to: "/universidade", label: "Universidade", icon: BookOpen },
  { to: "/materiais", label: "Materiais", icon: FolderDown },
  { to: "/equipe", label: "Equipe", icon: UsersRound },
  { to: "/campanhas", label: "Campanhas", icon: Megaphone },
] as const;

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const { isAdmin } = useAuth();
  const pending = useQuery({ queryKey: ["admin-pending-count"], enabled: isAdmin, queryFn: async () => { const { count, error } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending"); if (error) throw error; return count ?? 0; }, refetchInterval: 60000 });
  return <nav className="grid gap-1" aria-label="Menu do portal">
    {navigation.map((item) => <Link key={item.to} to={item.to} onClick={onNavigate} className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground", location.pathname === item.to && "bg-sidebar-accent text-sidebar-foreground")}><item.icon className="size-[18px]" />{item.label}</Link>)}
    {isAdmin && <Link to="/admin" onClick={onNavigate} className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent", location.pathname.startsWith("/admin") && "bg-sidebar-accent text-sidebar-foreground")}><ShieldCheck className="size-[18px]"/>Administração{(pending.data ?? 0) > 0 && <span className="ml-auto rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">{pending.data}</span>}</Link>}
  </nav>;
}

function AccountFooter() {
  const { profile, signOut } = useAuth();
  return <div className="mt-auto border-t border-sidebar-border pt-4"><div className="flex items-center gap-3 px-2"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar-accent text-xs font-bold text-sidebar-primary">{initials(profile?.full_name ?? "")}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-sidebar-foreground">{profile?.full_name || "Parceiro"}</p><p className="truncate text-xs text-sidebar-foreground/55">{profile?.email}</p></div><Button variant="ghost" size="icon" onClick={() => void signOut()} className="text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground" aria-label="Sair da conta"><LogOut /></Button></div></div>;
}

function AccessGate({ children }: { children: ReactNode }) {
  const { user, profile, loading, consented, recordConsent, isAdmin, signOut } = useAuth();
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [saving, setSaving] = useState(false);
  if (loading && (!user || profile?.id !== user.id)) return <LoadingScreen />;
  if (!user) return <Navigate to="/entrar" replace />;
  if (!consented) return <main className="grid min-h-screen place-items-center bg-secondary/40 p-5"><section className="w-full max-w-lg rounded-2xl border bg-card p-7 shadow-soft"><span className="grid size-11 place-items-center rounded-xl bg-accent text-accent-foreground"><ShieldCheck /></span><h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight">Antes de começar</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Precisamos registrar seu aceite para liberar o portal. Cada finalidade pode ser compreendida nos documentos abaixo.</p><div className="mt-6 grid gap-4"><label className="flex cursor-pointer items-start gap-3 text-sm leading-5"><Checkbox checked={terms} onCheckedChange={(value) => setTerms(value === true)} className="mt-0.5" /><span>Li e aceito os <Link to="/programa" className="font-semibold underline">Termos do Programa de Parceiros</Link>.</span></label><label className="flex cursor-pointer items-start gap-3 text-sm leading-5"><Checkbox checked={privacy} onCheckedChange={(value) => setPrivacy(value === true)} className="mt-0.5" /><span>Li a <Link to="/privacidade" className="font-semibold underline">Política de Privacidade</Link> e estou ciente do tratamento de dados.</span></label></div><Button className="mt-6 w-full" disabled={!terms || !privacy || saving} onClick={async () => { setSaving(true); try { await recordConsent(false); toast.success("Consentimento registrado"); } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível registrar"); } finally { setSaving(false); } }}>{saving ? "Registrando…" : "Registrar e continuar"}<ChevronRight /></Button><Button variant="ghost" className="mt-2 w-full" onClick={() => void signOut()}>Sair</Button></section></main>;
  if (!isAdmin && profile?.status !== "approved") {
    const rejected = profile?.status === "rejected";
    const suspended = profile?.status === "suspended";
    return <main className="grid min-h-screen place-items-center bg-secondary/40 p-5"><section className="w-full max-w-xl rounded-2xl border bg-card p-8 text-center shadow-soft"><span className={cn("mx-auto grid size-14 place-items-center rounded-2xl", rejected || suspended ? "bg-destructive/10 text-destructive" : "bg-warning text-warning-foreground")}>{rejected || suspended ? <XCircle className="size-7" /> : <Clock3 className="size-7" />}</span><p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">Status da inscrição</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">{rejected ? "Inscrição não aprovada" : suspended ? "Conta temporariamente suspensa" : "Estamos analisando seu perfil"}</h1><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">{rejected ? profile.rejection_reason || "Entre em contato com a equipe do programa para entender esta decisão." : suspended ? "Seu acesso comercial está pausado. A administração poderá revisar sua situação." : "Seu cadastro foi recebido. Após a aprovação administrativa, seu link, treinamentos e CRM serão liberados neste mesmo acesso."}</p><div className="mt-6 rounded-xl bg-muted p-4 text-left text-sm"><strong>O que acontece agora?</strong><ul className="mt-2 grid gap-2 text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-foreground" />E-mail confirmado</li><li className="flex gap-2"><Clock3 className="mt-0.5 size-4 shrink-0 text-warning-foreground" />Análise de perfil e elegibilidade</li><li className="flex gap-2"><Clock3 className="mt-0.5 size-4 shrink-0 text-warning-foreground" />Ativação dos recursos comerciais</li></ul></div><Button variant="outline" className="mt-6" onClick={() => void signOut()}><LogOut />Sair da conta</Button></section></main>;
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { profile } = useAuth();
  return <AccessGate><div className="min-h-screen bg-background"><aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar p-4 lg:flex"><div className="px-2 py-3"><Brand inverse /></div><div className="mt-7"><Navigation /></div><AccountFooter /></aside><div className="lg:pl-64"><header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-lg sm:px-7"><div className="flex items-center gap-3"><Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu"><Menu /></Button></SheetTrigger><SheetContent side="left" className="flex w-72 flex-col border-sidebar-border bg-sidebar"><SheetHeader><SheetTitle><Brand inverse /></SheetTitle></SheetHeader><Navigation onNavigate={() => setOpen(false)} /><AccountFooter /></SheetContent></Sheet><div><p className="text-sm font-semibold">Portal do parceiro</p><p className="hidden text-xs text-muted-foreground sm:block">Brasil · BRL · America/Campo_Grande</p></div></div><div className="flex items-center gap-2"><span className="hidden rounded-full bg-success px-3 py-1 text-xs font-semibold text-success-foreground sm:inline-flex">Conta ativa</span></div></header><main className="mx-auto w-full max-w-[1500px] p-4 sm:p-7">{children}</main><footer className="mx-auto flex max-w-[1500px] flex-col gap-2 px-7 pb-6 text-xs text-muted-foreground sm:flex-row sm:justify-between"><span>© 2026 ICATRIX PARTNERS</span><span className="inline-flex items-center gap-1"><FileText className="size-3" />Relações comerciais transparentes e dados protegidos.</span></footer></div></div></AccessGate>;
}
