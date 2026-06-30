interface Props {
  activeDisasters: number;
  satellitesTracked: number;
  tasksAssigned: number;
  responseMs: number | null;
  baselineMs: number;
}

export function BottomStatsStrip({ activeDisasters, satellitesTracked, tasksAssigned, responseMs, baselineMs }: Props) {
  return (
    <div className="flex h-12 shrink-0 items-stretch border-t border-[var(--border)] bg-[var(--card)]/60">
      <Stat label="Active Disasters" value={activeDisasters.toString().padStart(2, "0")} />
      <Stat label="Satellites Tracked" value={`${satellitesTracked}/6`} />
      <Stat label="Tasks Assigned" value={tasksAssigned.toString().padStart(2, "0")} />
      <Stat
        label="Response Time"
        value={responseMs ? `${responseMs}MS` : "—"}
        sub={`vs ${baselineMs}MS manual`}
        accent
      />
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="flex flex-1 items-center justify-between border-r border-[var(--border)] px-4 last:border-r-0">
      <span className="section-label">{label}</span>
      <div className="text-right">
        <span className={`metric-num text-lg font-semibold ${accent ? "text-[var(--cyan)]" : "text-[var(--foreground)]"}`}>{value}</span>
        {sub && <span className="metric-num ml-2 text-[10px] text-[var(--muted-foreground)]">{sub}</span>}
      </div>
    </div>
  );
}
