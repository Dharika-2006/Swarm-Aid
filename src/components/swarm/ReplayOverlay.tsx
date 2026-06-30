import { X } from "lucide-react";

interface Props {
  onExit: () => void;
}

export function ReplayOverlay({ onExit }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center">
      <div className="glass-panel pointer-events-auto relative w-[min(380px,86vw)] rounded-md p-4 shadow-2xl shadow-black/60 animate-fade-in">
        <button
          onClick={onExit}
          aria-label="Close"
          className="absolute right-2 top-2 rounded-sm border border-[var(--border)] bg-[var(--secondary)] p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <X className="h-3 w-3" />
        </button>

        <p className="section-label text-[var(--amber)]">Turkey · Feb 6, 2023</p>

        <div className="mt-3 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-[11px] uppercase tracking-[0.14em] text-[var(--cyan)]">
              SwarmAid
            </span>
            <span className="metric-num text-lg font-bold text-[var(--cyan)]">
              T+2h 14m
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 opacity-80">
            <span className="font-display text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
              Manual Dispatch
            </span>
            <span className="metric-num text-lg font-semibold text-[var(--foreground)]/70">
              T+6h 00m
            </span>
          </div>
        </div>

        <div className="mt-3 border-t border-[var(--border)] pt-2.5">
          <p className="text-[11px] text-[var(--foreground)]">
            <span className="font-display font-semibold text-[var(--cyan)]">4 hours earlier</span>
            <span className="text-[var(--muted-foreground)]"> · real rescue window extended.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
