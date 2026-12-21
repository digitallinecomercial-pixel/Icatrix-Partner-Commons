import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-30 border-b border-sidebar-border">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link to="/" aria-label="ICATRIX PARTNERS — início"><Brand inverse /></Link>
        <nav className="hidden items-center gap-8 text-sm text-hero-muted md:flex" aria-label="Navegação principal">
          <a className="transition-colors hover:text-hero-foreground" href="#programa">O programa</a>
          <a className="transition-colors hover:text-hero-foreground" href="#como-funciona">Como funciona</a>
          <a className="transition-colors hover:text-hero-foreground" href="#comissoes">Comissões</a>
          <a className="transition-colors hover:text-hero-foreground" href="#recursos">Recursos</a>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden text-hero-muted hover:bg-sidebar-accent hover:text-hero-foreground sm:inline-flex"><Link to="/entrar">Entrar</Link></Button>
          <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/cadastro">Seja parceiro <ArrowUpRight /></Link></Button>
        </div>
      </div>
    </header>
  );
}
