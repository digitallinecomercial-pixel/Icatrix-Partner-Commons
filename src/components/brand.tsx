import { cn } from "@/lib/utils";

export function Brand({ inverse = false, compact = false, className }: { inverse?: boolean; compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg aria-hidden="true" viewBox="0 0 40 40" className="size-9 shrink-0">
        <rect width="40" height="40" rx="12" fill={inverse ? "oklch(0.77 0.17 200)" : "oklch(0.27 0.09 258)"} />
        <path d="M12 27V13M12 20h7a5 5 0 0 1 5 5v2M12 20h7a5 5 0 0 0 5-5v-2" fill="none" stroke={inverse ? "oklch(0.19 0.065 258)" : "oklch(0.99 0.003 240)"} strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="28" cy="20" r="2.5" fill={inverse ? "oklch(0.19 0.065 258)" : "oklch(0.77 0.17 200)"} />
      </svg>
      {!compact && (
        <span className={cn("leading-none", inverse ? "text-hero-foreground" : "text-foreground")}>
          <span className="block font-display text-[15px] font-extrabold tracking-[0.14em]">ICATRIX</span>
          <span className={cn("mt-1 block text-[9px] font-semibold tracking-[0.32em]", inverse ? "text-hero-muted" : "text-muted-foreground")}>PARTNERS</span>
        </span>
      )}
    </span>
  );
}
