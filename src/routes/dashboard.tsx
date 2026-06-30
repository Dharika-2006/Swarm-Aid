import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useReducer, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import { Satellite as SatIcon, Radio, Zap, LogOut } from "lucide-react";
import { isAuthenticated, logout, getUser } from "@/lib/auth";

import {
  SEED_SATELLITES, SEED_DISASTERS, TURKEY_REPLAY,
  type Satellite, type Disaster, type CbbaResult, type AlgoStatus, type Assignment,
} from "@/lib/swarm-data";
import { SatelliteMap } from "@/components/swarm/SatelliteMap";
import { DisasterFeed } from "@/components/swarm/DisasterFeed";
import { MissionControl } from "@/components/swarm/MissionControl";
import { BottomStatsStrip } from "@/components/swarm/BottomStatsStrip";
import { ReplayOverlay } from "@/components/swarm/ReplayOverlay";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "SwarmAid — Mission Control" },
      { name: "description", content: "Real-time satellite swarm coordination dashboard for disaster relief." },
    ],
  }),
  component: Dashboard,
});

const MANUAL_BASELINE_MS = 4200;

function Dashboard() {
  const navigate = useNavigate();

  // Auth guard
  useEffect(() => {
    if (!isAuthenticated()) {
      navigate({ to: "/login" });
    }
  }, [navigate]);

  const [satellites, setSatellites] = useState<Satellite[]>(() =>
    SEED_SATELLITES.map((s) => ({ ...s })),
  );
  const [disasters, setDisasters] = useState<Disaster[]>(SEED_DISASTERS);

  const [activeDisasterId, setActiveDisasterId] = useState<string | null>(null);
  const [pulseDisasterId, setPulseDisasterId] = useState<string | null>(null);
  const [algoStatus, setAlgoStatus] = useState<AlgoStatus>("IDLE");
  const [cbba, setCbba] = useState<CbbaResult | null>(null);
  const [cbbaIteration, setCbbaIteration] = useState(0);
  const [weights, setWeights] = useState({ severity: 0.7, fuel: 0.3, overlap: 0.4 });
  const [autoMode, setAutoMode] = useState(true);
  const [pendingPlan, setPendingPlan] = useState<CbbaResult | null>(null);
  const [replayMode, setReplayMode] = useState(false);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [responseMs, setResponseMs] = useState<number | null>(null);
  const [flashSatId, setFlashSatId] = useState<string | null>(null);
  const lastFlashRef = useRef<string | null>(null);
  const [, force] = useReducer((n) => n + 1, 0);

  const satsRef = useRef(satellites);
  satsRef.current = satellites;

  // Orbital animation loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = satsRef.current.map((s) => {
        if (s.status === "DEAD") return s;
        const phase = s.phase + s.speed * dt;
        const lat = s.centerLat + s.radiusLat * Math.sin(phase);
        const lng = ((s.centerLng + s.radiusLng * Math.cos(phase) + 540) % 360) - 180;
        return { ...s, phase, lat, lng };
      });
      satsRef.current = next;
      setSatellites(next);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Force periodic re-render so the time-ago labels update
  useEffect(() => {
    const id = setInterval(force, 30_000);
    return () => clearInterval(id);
  }, []);

  // CBBA simulator
  const runCbba = (targetDisasters: Disaster[]) => {
    return new Promise<CbbaResult>((resolve) => {
      setBusy(true);
      setAlgoStatus("CONVERGING");
      const ITERS = 12;
      const startT = performance.now();
      let i = 0;
      setCbbaIteration(0);
      const tick = setInterval(() => {
        i += 1;
        setCbbaIteration(i);
        const alive = satsRef.current.filter((s) => s.status !== "DEAD");
        const candidates = alive.filter((s) => s.id !== lastFlashRef.current);
        const pool = candidates.length ? candidates : alive;
        if (pool.length) {
          const pick = pool[Math.floor(Math.random() * pool.length)].id;
          lastFlashRef.current = pick;
          setFlashSatId(pick);
          setTimeout(() => {
            setFlashSatId((cur) => (cur === pick ? null : cur));
          }, 360);
        }
        if (i >= ITERS) {
          clearInterval(tick);
          const elapsed = Math.round(performance.now() - startT) + 30;
          const assignments = computeAssignments(satsRef.current, targetDisasters, weights);
          const result: CbbaResult = { iterations: ITERS, convergenceMs: elapsed > 1500 ? 847 : elapsed, assignments };
          setCbba(result);
          setResponseMs(result.convergenceMs);
          setAlgoStatus("ASSIGNED");
          setBusy(false);
          resolve(result);
        }
      }, 90);
    });
  };

  const commitAssignments = (assignments: Assignment[]) => {
    setSatellites((cur) =>
      cur.map((s) => {
        if (s.status === "DEAD") return s;
        const a = assignments.find((x) => x.satId === s.id);
        return { ...s, task: a ? a.disasterId : null, status: a ? "ASSIGNED" : "IDLE" };
      }),
    );
  };

  const triggerDisaster = async (id: string) => {
    if (busy) return;
    setActiveDisasterId(id);
    setPulseDisasterId(id);
    setTimeout(() => setPulseDisasterId(null), 4500);
    setDisasters((cur) => cur.map((d) => (d.id === id ? { ...d, isNew: false } : d)));

    const targets = disasters.map((d) => (d.id === id ? { ...d, isNew: false } : d));
    const result = await runCbba(targets);

    if (autoMode) {
      commitAssignments(result.assignments);
      toast.success(`Plan committed — ${result.assignments.length} satellites assigned`);
    } else {
      setPendingPlan(result);
      toast(`CBBA plan ready. ${result.assignments.length} assignments pending approval.`, { icon: "⏳" });
    }
  };

  const approvePlan = () => {
    if (!pendingPlan) return;
    commitAssignments(pendingPlan.assignments);
    setPendingPlan(null);
    toast.success("Mission plan approved");
  };

  const rejectPlan = () => {
    setPendingPlan(null);
    toast("Override mode — assign manually from satellite popovers");
  };

  const killSat = async (id: string) => {
    if (busy) return;
    setSatellites((cur) => cur.map((s) => (s.id === id ? { ...s, status: "DEAD", task: null } : s)));
    toast.error(`Satellite ${id} failed. Swarm replanning in progress.`);
    if (activeDisasterId) {
      const targets = disasters.filter((d) => d.id === activeDisasterId);
      const result = await runCbba(targets);
      if (autoMode) commitAssignments(result.assignments);
      else setPendingPlan(result);
    }
  };

  const restoreSat = (id: string) => {
    setSatellites((cur) => cur.map((s) => (s.id === id ? { ...s, status: "IDLE" } : s)));
    toast.success(`Satellite ${id} restored`);
  };

  const [showReplayCard, setShowReplayCard] = useState(false);

  const replayTurkey = async () => {
    if (busy) return;
    setReplayMode(true);
    setShowReplayCard(false);
    setDisasters((cur) => {
      const exists = cur.find((d) => d.id === TURKEY_REPLAY.id);
      return exists ? cur : [TURKEY_REPLAY, ...cur];
    });
    setFlyTo({ lat: 37.2, lng: 38.0, zoom: 6 });
    await new Promise((r) => setTimeout(r, 800));
    await triggerDisaster(TURKEY_REPLAY.id);
    setShowReplayCard(true);
  };

  const exitReplay = () => {
    setReplayMode(false);
    setShowReplayCard(false);
    setFlyTo({ lat: 20, lng: 60, zoom: 3 });
  };

  // Seed motion nudge
  useEffect(() => {
    const t = setTimeout(() => {
      setSatellites((cur) => cur.map((s) =>
        s.id === "SAT-01" || s.id === "SAT-02" ? { ...s, speed: s.speed * 1.4 } : s,
      ));
    }, 2000);
    return () => clearTimeout(t);
  }, []);

  // Auto-run CBBA on load so connection lines appear immediately
  const autoRanRef = useRef(false);
  useEffect(() => {
    if (autoRanRef.current) return;
    autoRanRef.current = true;
    const t = setTimeout(() => {
      triggerDisaster(SEED_DISASTERS[0].id);
    }, 1200);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const assignmentsForMap: Assignment[] = pendingPlan
    ? pendingPlan.assignments
    : satellites
        .filter((s) => s.task)
        .map((s) => ({ satId: s.id, disasterId: s.task! }));

  const aliveSats = satellites.filter((s) => s.status !== "DEAD").length;
  const depleted = aliveSats === 0;
  const coveragePct = Math.min(100, (aliveSats / 6) * 100 * 0.85 + (algoStatus === "ASSIGNED" ? 15 : 0));

  const handleLogout = () => {
    logout();
    navigate({ to: "/login" });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#0F1626",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#E8EEF4",
            fontFamily: "Inter, system-ui, sans-serif",
            borderRadius: 6,
          },
        }}
      />

      {/* Top bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--card)]/60 px-4">
        <div className="flex items-center gap-2.5">
          <div className="grid h-7 w-7 place-items-center rounded-sm bg-[var(--cyan)]/15 ring-1 ring-[var(--cyan)]/40">
            <SatIcon className="h-3.5 w-3.5 text-[var(--cyan)]" />
          </div>
          <div>
            <h1 className="font-display text-sm font-bold tracking-wide">
              SWARM<span className="text-[var(--cyan)]">AID</span>
            </h1>
            <p className="metric-num -mt-0.5 text-[9px] text-[var(--muted-foreground)]">
              MISSION CONTROL · v0.1
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[10px]">
          <div className="metric-num flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <Radio className="h-3 w-3 text-[var(--success)]" /> GDACS LINK · LIVE
          </div>
          <div className="metric-num flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <Zap className="h-3 w-3 text-[var(--cyan)]" /> {aliveSats} AGENTS
          </div>
          <button
            onClick={handleLogout}
            className="metric-num flex items-center gap-1.5 rounded-sm bg-[var(--secondary)] px-2 py-1 text-[9px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)] transition-colors"
            title={`Logout — ${getUser() ?? ''}`}
          >
            <LogOut className="h-3 w-3" /> LOGOUT
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <DisasterFeed
          disasters={disasters}
          activeId={activeDisasterId}
          onSelect={(id) => !replayMode && triggerDisaster(id)}
          onReplayTurkey={replayTurkey}
          busy={busy}
        />

        <main className="relative min-w-0 flex-1">
          {replayMode && (
            <div className="absolute inset-x-0 top-0 z-[600] flex items-center justify-center gap-3 border-b border-[var(--amber)]/40 bg-[var(--amber)]/10 py-1.5 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--amber)] blink" />
              <span className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--amber)]">
                Replay Mode · Turkey M7.8 · 2023-02-06 04:17 UTC
              </span>
              <button
                onClick={exitReplay}
                className="metric-num rounded-sm bg-[var(--amber)]/20 px-2 py-0.5 text-[9px] text-[var(--amber)] hover:bg-[var(--amber)]/30"
              >
                EXIT
              </button>
            </div>
          )}

          <SatelliteMap
            satellites={satellites}
            disasters={disasters}
            assignments={assignmentsForMap}
            activeDisasterId={activeDisasterId}
            pulseDisasterId={pulseDisasterId}
            flashSatId={flashSatId}
            onKillSat={killSat}
            onRestoreSat={restoreSat}
            algoStatus={algoStatus}
            flyTo={flyTo}
          />

          {replayMode && showReplayCard && <ReplayOverlay onExit={exitReplay} />}
        </main>

        <MissionControl
          satellites={satellites}
          disasters={disasters}
          algoStatus={algoStatus}
          cbba={cbba}
          cbbaIteration={cbbaIteration}
          coveragePct={coveragePct}
          weights={weights}
          setWeights={setWeights}
          autoMode={autoMode}
          setAutoMode={setAutoMode}
          pendingApproval={!!pendingPlan}
          onApprove={approvePlan}
          onReject={rejectPlan}
          depleted={depleted}
        />
      </div>

      <BottomStatsStrip
        activeDisasters={disasters.length}
        satellitesTracked={aliveSats}
        tasksAssigned={satellites.filter((s) => s.task).length}
        responseMs={responseMs}
        baselineMs={MANUAL_BASELINE_MS}
      />
    </div>
  );
}

function computeAssignments(
  sats: Satellite[],
  disasters: Disaster[],
  weights: { severity: number; fuel: number; overlap: number },
): Assignment[] {
  const alive = sats.filter((s) => s.status !== "DEAD");
  if (!alive.length || !disasters.length) return [];

  const out: Assignment[] = [];
  const counts: Record<string, number> = {};

  const sortedD = [...disasters].sort((a, b) => b.severityLevel - a.severityLevel);

  for (const sat of alive) {
    if (weights.fuel > 0.6 && sat.fuelPct < 60) continue;
    let best: { d: Disaster; score: number } | null = null;
    for (const d of sortedD) {
      const dist = Math.hypot(sat.lat - d.lat, sat.lng - d.lng);
      const overlapPenalty = (counts[d.id] || 0) * weights.overlap * 30;
      const score = weights.severity * d.severityLevel * 40 - dist - overlapPenalty - (1 - sat.fuelPct / 100) * weights.fuel * 50;
      if (!best || score > best.score) best = { d, score };
    }
    if (best && best.score > -50) {
      if ((counts[best.d.id] || 0) < 2) {
        out.push({ satId: sat.id, disasterId: best.d.id });
        counts[best.d.id] = (counts[best.d.id] || 0) + 1;
      }
    }
  }
  return out;
}
