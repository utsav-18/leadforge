import { Flame } from "lucide-react";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`bg-brand text-brand-foreground inline-flex shrink-0 items-center justify-center rounded-lg shadow-sm ${className}`}
    >
      <Flame className="size-[55%]" strokeWidth={2.25} />
    </span>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span
        className={`text-lg font-semibold tracking-tight ${inverted ? "text-white" : "text-foreground"}`}
      >
        LeadForge
      </span>
    </span>
  );
}
