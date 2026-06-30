import type { Disaster } from "@/lib/swarm-data";
import { timeAgo } from "@/lib/swarm-data";
import { Waves, Wind, Mountain, History } from "lucide-react";

const ICON: Record<Disaster["type"], typeof Waves> = {
  earthquake: Mountain,
  flood: Waves,
  cyclone: Wind,
};

const SEV_COLOR: Record<number, string> = {
  1: "text-[var(--success)] ring-[var(--success)]/40 bg-[var(--success)]/10",
  2: "text-[var(--success)] ring-[var(--success)]/40 bg-[var(--success)]/10",
  3: "text-[var(--amber)] ring-[var(--amber)]/40 bg-[var(--amber)]/10",
  4: "text-[var(--danger)] ring-[var(--danger)]/40 bg-[var(--danger)]/10",
  5: "text-[var(--danger)] ring-[var(--danger)]/40 bg-[var(--danger)]/10",
};

interface Props {
  disasters: Disaster[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onReplayTurkey: () => void;
  busy: boolean;
}

export function DisasterFeed({ disasters, activeId, onSelect, onReplayTurkey, busy }: Props) {
  const hasActive = disasters.length > 0;
  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--card)]/60">
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        {hasActive && <span className="h-2 w-2 rounded-full bg-[var(--danger)] blink" />}
        <h2 className="section-label">Disaster Feed</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {disasters.length === 0 && (
          <p className="px-1 py-6 text-center text-xs text-[var(--muted-foreground)]">
            No active alerts. Monitoring…
          </p>
        )}
        <div className="flex flex-col gap-2">
          {disasters.map((d) => {
            const Icon = ICON[d.type];
            const active = activeId === d.id;
            return (
              <button
                key={d.id}
                disabled={busy}
                onClick={() => onSelect(d.id)}
                className={`group relative rounded-md border bg-[var(--card)] p-3 text-left transition-colors disabled:opacity-60
                  ${active
                    ? "border-[var(--cyan)]/50 ring-1 ring-[var(--cyan)]/30"
                    : "border-[var(--border)] hover:border-[var(--cyan)]/30"}`}
              >
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-sm bg-[var(--secondary)] ring-1 ring-[var(--border)]">
                    <Icon className="h-3.5 w-3.5 text-[var(--cyan)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display truncate text-[13px] font-bold">
                        {d.country}
                      </span>
                      {d.isNew && (
                        <span className="metric-num shrink-0 rounded-sm bg-[var(--cyan)]/15 px-1.5 py-0.5 text-[9px] text-[var(--cyan)] ring-1 ring-[var(--cyan)]/40">
                          NEW
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">
                      {d.name}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className={`metric-num rounded-sm px-1.5 py-0.5 text-[10px] font-medium ring-1 ${SEV_COLOR[d.severityLevel]}`}>
                        {d.severity}
                      </span>
                      <span className="metric-num text-[10px] text-[var(--muted-foreground)]">
                        {timeAgo(d.occurredAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[var(--border)] p-3">
        <button
          onClick={onReplayTurkey}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--amber)]/40 bg-[var(--amber)]/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--amber)] transition-colors hover:bg-[var(--amber)]/20 disabled:opacity-50"
        >
          <History className="h-3.5 w-3.5" />
          Replay: Turkey 2023
        </button>
      </div>
    </aside>
  );
}
