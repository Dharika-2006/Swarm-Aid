import { useEffect, useRef, useState, type CSSProperties } from "react";

import type { Satellite, Disaster, Assignment } from "@/lib/swarm-data";
import { X, RefreshCw } from "lucide-react";

interface Props {
  satellites: Satellite[];
  disasters: Disaster[];
  assignments: Assignment[];
  activeDisasterId: string | null;
  pulseDisasterId: string | null;
  flashSatId: string | null;
  onKillSat: (id: string) => void;
  onRestoreSat: (id: string) => void;
  algoStatus: "IDLE" | "CONVERGING" | "ASSIGNED";
  flyTo: { lat: number; lng: number; zoom: number } | null;
}

export function SatelliteMap(props: Props) {
  const {
    satellites, disasters, assignments,
    activeDisasterId, pulseDisasterId, flashSatId, onKillSat, onRestoreSat, algoStatus, flyTo,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const [, setTick] = useState(0);
  const [hoverSat, setHoverSat] = useState<string | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    let map: any;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;
      LRef.current = L;
      map = L.map(containerRef.current, {
        center: [20, 60],
        zoom: 3,
        zoomControl: true,
        attributionControl: true,
        worldCopyJump: true,
        preferCanvas: true,
      });
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png", {
        attribution: "© OpenStreetMap © CARTO",
        subdomains: "abcd",
        maxZoom: 19,
      }).addTo(map);
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png", {
        subdomains: "abcd",
        maxZoom: 19,
        opacity: 0.7,
      }).addTo(map);
      mapRef.current = map;

      // Force re-render on any map event so SVG overlay stays in sync
      const rerender = () => setTick((n) => n + 1);
      map.on("move zoom moveend zoomend resize viewreset", rerender);

      const ro = new ResizeObserver(() => {
        map.invalidateSize();
        if (containerRef.current) {
          const r = containerRef.current.getBoundingClientRect();
          setSize({ w: r.width, h: r.height });
        }
        rerender();
      });
      ro.observe(containerRef.current!);

      // Initial size
      const r = containerRef.current.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
      rerender();
    })();
    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !flyTo) return;
    mapRef.current.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom, { duration: 1.4 });
  }, [flyTo]);

  // Project lat/lng → pixel coords in SVG space (== container space)
  const project = (lat: number, lng: number): { x: number; y: number } | null => {
    const map = mapRef.current;
    if (!map) return null;
    try {
      const p = map.latLngToContainerPoint([lat, lng]);
      return { x: Math.round(p.x), y: Math.round(p.y) };
    } catch {
      return null;
    }
  };

  // Derive arc color
  const arcColor = algoStatus === "CONVERGING" ? "#FF8C00" : "#00D4FF";

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">

      {/* ── SVG overlay — sits directly on top of the Leaflet div ── */}
      <svg
        className="pointer-events-none absolute left-0 top-0 z-[500]"
        width={size.w || undefined}
        height={size.h || undefined}
        viewBox={size.w ? `0 0 ${size.w} ${size.h}` : undefined}
        overflow="visible"
      >
        <defs>
          <radialGradient id="coverGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#00D4FF" stopOpacity="0.22" />
            <stop offset="70%"  stopColor="#00D4FF" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#00D4FF" stopOpacity="0"    />
          </radialGradient>

          {/* Glow filter for arcs */}
          <filter id="arc-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ── Coverage footprints ── */}
        {satellites.filter(s => s.status !== "DEAD").map((s) => {
          const p = project(s.lat, s.lng);
          if (!p) return null;
          return <circle key={`cov-${s.id}`} cx={p.x} cy={p.y} r={70} fill="url(#coverGrad)" />;
        })}

        {/* ── Comet-tail orbit trails ── */}
        {satellites.filter(s => s.status !== "DEAD").map((s) => {
          const STEPS = 28;
          const ARC = Math.PI / 2;
          const pts: Array<{ x: number; y: number } | null> = [];
          for (let i = 0; i <= STEPS; i++) {
            const t = i / STEPS;
            const ph = s.phase - ARC * (1 - t);
            const lat = s.centerLat + s.radiusLat * Math.sin(ph);
            const lng = ((s.centerLng + s.radiusLng * Math.cos(ph) + 540) % 360) - 180;
            pts.push(project(lat, lng));
          }
          const segs: React.ReactNode[] = [];
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i];
            if (!a || !b) continue;
            if (Math.abs(a.x - b.x) > size.w * 0.5) continue;
            const t = i / pts.length;
            segs.push(
              <line
                key={`tr-${s.id}-${i}`}
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="#00D4FF"
                strokeWidth={0.5 + t * 1.4}
                strokeOpacity={t * 0.5}
                strokeLinecap="round"
              />,
            );
          }
          return <g key={`tr-${s.id}`}>{segs}</g>;
        })}

        {/* ── Assignment arcs — permanent, no CSS animation ── */}
        {assignments.map((a) => {
          const sat = satellites.find((s) => s.id === a.satId);
          const dis = disasters.find((d) => d.id === a.disasterId);
          if (!sat || !dis || sat.status === "DEAD") return null;

          const sp = project(sat.lat, sat.lng);
          const dp = project(dis.lat, dis.lng);
          if (!sp || !dp) return null;

          const dist = Math.hypot(sp.x - dp.x, sp.y - dp.y);
          if (dist < 5) return null;

          // Control point for bezier — lift it 25% of chord length upward
          const mx = (sp.x + dp.x) / 2;
          const my = (sp.y + dp.y) / 2 - dist * 0.28;

          const pathD = `M ${sp.x} ${sp.y} Q ${mx} ${my} ${dp.x} ${dp.y}`;

          return (
            <g key={`arc-${a.satId}-${a.disasterId}`} filter="url(#arc-glow)">
              {/* Fat outer glow */}
              <path d={pathD} stroke={arcColor} strokeWidth={14} fill="none" strokeOpacity={0.12} strokeLinecap="round" />
              {/* Mid glow */}
              <path d={pathD} stroke={arcColor} strokeWidth={6}  fill="none" strokeOpacity={0.28} strokeLinecap="round" />
              {/* Core line */}
              <path d={pathD} stroke={arcColor} strokeWidth={2}  fill="none" strokeOpacity={1}    strokeLinecap="round" />
              {/* White shimmer */}
              <path d={pathD} stroke="white"    strokeWidth={0.8} fill="none" strokeOpacity={0.55} strokeLinecap="round" />
            </g>
          );
        })}
      </svg>

      {/* ── Disaster markers (HTML positioned) ── */}
      <div className="pointer-events-none absolute inset-0 z-[510]">
        {disasters.map((d) => {
          const p = project(d.lat, d.lng);
          if (!p) return null;
          const isActive = activeDisasterId === d.id;
          const isPulsing = pulseDisasterId === d.id;
          return (
            <div
              key={d.id}
              className="absolute"
              style={{ left: p.x - 7, top: p.y - 7 }}
            >
              <div className="disaster-marker relative">
                {isPulsing && (
                  <>
                    <span className="disaster-pulse" />
                    <span className="disaster-pulse" style={{ animationDelay: "0.5s" }} />
                    <span className="disaster-pulse" style={{ animationDelay: "1s" }} />
                  </>
                )}
              </div>
              {isActive && (
                <div className="metric-num mt-1 -translate-x-1/2 rounded-sm bg-[#0A0F1E]/90 px-1.5 py-0.5 text-[9px] text-[var(--danger)] ring-1 ring-[var(--danger)]/40">
                  {d.severity}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Satellite dots (HTML positioned) ── */}
      <div className="pointer-events-none absolute inset-0 z-[520]">
        {satellites.map((s) => {
          const p = project(s.lat, s.lng);
          if (!p) return null;
          const dead = s.status === "DEAD";
          const hovered = hoverSat === s.id;
          return (
            <div
              key={s.id}
              className="pointer-events-auto absolute"
              style={{ left: p.x - 11, top: p.y - 11 }}
              onMouseEnter={() => setHoverSat(s.id)}
              onMouseLeave={() => setHoverSat((cur) => (cur === s.id ? null : cur))}
            >
              <div className={`sat-dot group ${dead ? "dead" : ""} ${hovered ? "is-hover" : ""} ${flashSatId === s.id ? "is-flash" : ""}`}>
                <span className="sat-ring" />
                <span className="sat-core" />
                {dead && (
                  <X className="absolute inset-0 z-10 m-auto h-3 w-3 text-white" strokeWidth={3} />
                )}
                <span className={`sat-label ${hovered ? "opacity-100" : "opacity-0"}`}>
                  {s.id}
                </span>
              </div>
              {hovered && (
                <SatPopover
                  sat={s}
                  onKill={() => onKillSat(s.id)}
                  onRestore={() => onRestoreSat(s.id)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SatPopover({ sat, onKill, onRestore }:
  { sat: Satellite; onKill: () => void; onRestore: () => void }) {
  const dead = sat.status === "DEAD";
  const style: CSSProperties = { transform: "translate(14px, -50%)", top: 8 };
  return (
    <div
      className="glass-panel absolute left-4 z-50 w-56 rounded-md p-3 text-xs shadow-xl shadow-black/50"
      style={style}
    >
      <div className="flex items-center justify-between">
        <span className="font-display text-sm font-bold text-[var(--cyan)]">{sat.id}</span>
        <span className={`metric-num text-[10px] ${dead ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
          {sat.status}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] text-[var(--muted-foreground)]">
        <div>ALT <span className="metric-num text-[var(--foreground)]">{sat.altitude}km</span></div>
        <div>INC <span className="metric-num text-[var(--foreground)]">{sat.inclination}°</span></div>
        <div>FUEL <span className="metric-num text-[var(--foreground)]">{sat.fuelPct}%</span></div>
        <div>TASK <span className="metric-num text-[var(--foreground)]">{sat.task ?? "—"}</span></div>
      </div>
      {dead ? (
        <button
          onClick={onRestore}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-sm bg-[var(--success)]/15 px-2 py-1.5 text-[11px] font-semibold text-[var(--success)] ring-1 ring-[var(--success)]/40 hover:bg-[var(--success)]/25"
        >
          <RefreshCw className="h-3 w-3" /> RESTORE
        </button>
      ) : (
        <button
          onClick={onKill}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-sm bg-[var(--danger)]/15 px-2 py-1.5 text-[11px] font-semibold text-[var(--danger)] ring-1 ring-[var(--danger)]/40 hover:bg-[var(--danger)]/25"
        >
          <X className="h-3 w-3" /> KILL
        </button>
      )}
    </div>
  );
}
