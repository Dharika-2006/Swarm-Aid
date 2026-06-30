import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { CbbaResult, Satellite, Disaster, AlgoStatus } from "@/lib/swarm-data";
import {
  Activity, Zap, Sliders, Check, AlertTriangle,
  Users, Package, Clock, MapPin, ChevronDown, ChevronRight,
  Shield, Truck, Radio, Cpu, Info,
} from "lucide-react";

// ─── Response plan templates per disaster type ────────────────────────────────
const RESPONSE_PLANS: Record<string, {
  phase: string; color: string; typeLabel: string;
  teams: { name: string; count: number; role: string }[];
  equipment: string[];
  personnel: { medical: number; rescue: number; logistics: number; comms: number };
  eta: { alert: string; deploy: string; full: string };
  supplies: { water: number; food: number; tents: number; medkits: number };
}> = {
  earthquake: {
    phase: "USAR + Medical Surge", color: "#FF6B35", typeLabel: "SEISMIC EVENT",
    teams: [
      { name: "USAR Teams", count: 3, role: "Urban search & rescue in collapsed structures" },
      { name: "Medical Emergency", count: 2, role: "Trauma stabilization & triage" },
      { name: "Heavy Equipment", count: 1, role: "Rubble clearing & building shoring" },
      { name: "CBRN Hazmat", count: 1, role: "Gas leak / hazardous material containment" },
    ],
    equipment: ["Ground-penetrating Radar (×4)", "Thermal Imaging Array", "Seismic Sensors (×12)", "Emergency Comms Nodes (×6)", "Medical Field Unit (×2)"],
    personnel: { medical: 45, rescue: 120, logistics: 30, comms: 15 },
    eta: { alert: "< 2 hrs", deploy: "12 – 24 hrs", full: "48 – 72 hrs" },
    supplies: { water: 50_000, food: 10_000, tents: 2_000, medkits: 5_000 },
  },
  flood: {
    phase: "Evacuation + Water Rescue", color: "#4ECDC4", typeLabel: "HYDRO EVENT",
    teams: [
      { name: "Water Rescue", count: 4, role: "Stranded survivor extraction by boat" },
      { name: "Medical Teams", count: 2, role: "Waterborne disease prevention & trauma" },
      { name: "Evacuation Units", count: 3, role: "Coastal / lowland population displacement" },
      { name: "Engineering", count: 1, role: "Levee breach assessment & repair" },
    ],
    equipment: ["Inflatable Rescue Boats (×8)", "Rescue Helicopters (×2)", "Portable Water Pumps (×20)", "Emergency Shelter Kits (×500)", "Chlorination Tablets (×50 000)"],
    personnel: { medical: 30, rescue: 90, logistics: 60, comms: 10 },
    eta: { alert: "< 1 hr", deploy: "6 – 12 hrs", full: "24 – 48 hrs" },
    supplies: { water: 80_000, food: 15_000, tents: 3_000, medkits: 3_000 },
  },
  cyclone: {
    phase: "Pre-landfall Evacuation", color: "#A8E6CF", typeLabel: "METEOROLOGICAL",
    teams: [
      { name: "Storm Response", count: 2, role: "Disaster coordination & rapid assessment" },
      { name: "Medical Teams", count: 2, role: "Injury treatment & surge capacity" },
      { name: "Evacuation Units", count: 4, role: "Coastal zone mass evacuation" },
      { name: "Engineering", count: 2, role: "Infrastructure inspection & power restoration" },
    ],
    equipment: ["Weather Radar Nodes (×4)", "Evacuation Buses (×20)", "Emergency Shelters (×50)", "Power Generators (×10)", "Satellite Phones (×200)"],
    personnel: { medical: 25, rescue: 60, logistics: 80, comms: 20 },
    eta: { alert: "< 6 hrs", deploy: "24 – 48 hrs", full: "72 – 96 hrs" },
    supplies: { water: 120_000, food: 20_000, tents: 5_000, medkits: 4_000 },
  },
};

function getDisasterType(disaster: Disaster): string {
  const t = disaster.type?.toLowerCase() ?? "";
  if (t.includes("earth") || t.includes("seismic") || t.includes("quake")) return "earthquake";
  if (t.includes("flood") || t.includes("cyclone") && t.includes("surge")) return "flood";
  if (t.includes("cyclone") || t.includes("hurricane") || t.includes("typhoon") || t.includes("storm")) return "cyclone";
  return "flood"; // sensible default
}

// ─── CBBA algorithm phases ───────────────────────────────────────────────────
const CBBA_PHASES = [
  { id: "INIT",  label: "1. Initialization",    icon: Cpu,    desc: "Each satellite τᵢ initialises its local bid bundle Bᵢ = {} and winning-bid list yᵢ = 0." },
  { id: "SCORE", label: "2. Scoring",           icon: Zap,    desc: "Utility computed: cᵢⱼ = α·sevⱼ − β·dist(τᵢ, dⱼ) − γ·overlap(dⱼ). Weight vector (α,β,γ) is user-tunable." },
  { id: "BID",   label: "3. Bidding",           icon: Radio,  desc: "Satellite picks highest-utility unassigned task & appends to bundle. Bids broadcast to all neighbours via inter-satellite link." },
  { id: "CONS",  label: "4. Consensus",         icon: Shield, desc: "On receipt, each agent updates yᵢ = max(yᵢ, yₖ) and releases own bid where outbid. Process repeats until no conflict." },
  { id: "CONV",  label: "5. Convergence",       icon: Check,  desc: "Algorithm terminates when ∀i: Bᵢ unchanged after a full broadcast round. Typical convergence: 8 – 14 iterations." },
];

// ─── Component ───────────────────────────────────────────────────────────────
interface Props {
  satellites: Satellite[];
  disasters: Disaster[];
  algoStatus: AlgoStatus;
  cbba: CbbaResult | null;
  cbbaIteration: number;
  coveragePct: number;
  weights: { severity: number; fuel: number; overlap: number };
  setWeights: (w: { severity: number; fuel: number; overlap: number }) => void;
  autoMode: boolean;
  setAutoMode: (v: boolean) => void;
  pendingApproval: boolean;
  onApprove: () => void;
  onReject: () => void;
  depleted: boolean;
}

export function MissionControl(props: Props) {
  const {
    satellites, disasters, algoStatus, cbba, cbbaIteration, coveragePct,
    weights, setWeights, autoMode, setAutoMode, pendingApproval,
    onApprove, onReject, depleted,
  } = props;

  const [openSection, setOpenSection] = useState<string | null>("action");
  const [openDisaster, setOpenDisaster] = useState<string | null>(null);

  const active   = satellites.filter((s) => s.status !== "DEAD").length;
  const assigned = satellites.filter((s) => s.task).length;

  const statusColor =
    algoStatus === "ASSIGNED"   ? "text-[var(--success)]" :
    algoStatus === "CONVERGING" ? "text-[var(--amber)]"   :
    "text-[var(--muted-foreground)]";

  const toggle = (id: string) => setOpenSection((cur) => (cur === id ? null : id));

  // Per-satellite fuel and assignment info
  const satRows = satellites.map((s) => {
    const dis = s.task ? disasters.find((d) => d.id === s.task) : null;
    return { ...s, disasterName: dis ? dis.country.split(",")[0] : null };
  });

  return (
    <aside className={`relative flex h-full w-[290px] shrink-0 flex-col gap-2 border-l border-[var(--border)] bg-[var(--card)]/60 p-2.5 overflow-y-auto text-[11px]
      ${depleted ? "ring-2 ring-inset ring-[var(--danger)]/60 animate-pulse" : ""}`}>

      {depleted && (
        <div className="rounded border border-[var(--danger)]/50 bg-[var(--danger)]/10 p-2.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--danger)]" />
            <span className="font-display text-xs font-bold text-[var(--danger)]">SWARM DEPLETED</span>
          </div>
          <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">Request external asset support</p>
        </div>
      )}

      {/* ── Mission Status ── */}
      <CollapsibleSection
        id="status" title="Mission Status" icon={<Activity className="h-3 w-3" />}
        open={openSection === "status"} onToggle={() => toggle("status")}
      >
        <div className="space-y-1.5">
          <Row label="Algorithm" value={algoStatus} valueClass={statusColor} />
          <Row label="Active Sats" value={`${active}/6`} />
          <Row label="Tasks Assigned" value={`${assigned}`} />
          <Row label="Coverage" value={`${coveragePct.toFixed(0)}%`} />
          <Row label="Disasters" value={`${disasters.length}`} />
        </div>

        {/* Satellite fuel + assignment table */}
        <div className="mt-2.5 space-y-1 border-t border-[var(--border)] pt-2">
          <p className="section-label mb-1.5">Satellite Fleet</p>
          {satRows.map((s) => (
            <div key={s.id} className="flex items-center gap-1.5">
              <div className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${
                s.status === "DEAD" ? "bg-[var(--danger)]" :
                s.task ? "bg-[var(--cyan)]" : "bg-[var(--success)]"
              }`} />
              <span className="metric-num w-14 text-[var(--foreground)]">{s.id}</span>
              <div className="flex-1 h-1 rounded-full bg-[var(--secondary)] overflow-hidden">
                <div className="h-full rounded-full bg-[var(--cyan)]/60 transition-all" style={{ width: `${s.fuelPct}%` }} />
              </div>
              <span className="metric-num w-8 text-right text-[var(--muted-foreground)]">{s.fuelPct}%</span>
              {s.disasterName && (
                <span className="metric-num max-w-[50px] truncate text-right text-[var(--cyan)]" title={s.disasterName}>→{s.disasterName}</span>
              )}
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* ── CBBA Algorithm Trace ── */}
      <CollapsibleSection
        id="algo" title="CBBA Algorithm" icon={<Cpu className="h-3 w-3 text-[var(--cyan)]" />}
        open={openSection === "algo"} onToggle={() => toggle("algo")}
        accent
      >
        <div className="mb-2.5 rounded border border-[var(--cyan)]/20 bg-[var(--cyan)]/5 p-2">
          <p className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--cyan)]">CBBA</span> — Consensus-Based Bundle Algorithm.
            A distributed, fault-tolerant task-allocation protocol where each satellite independently computes
            utility bids, then converges to a globally consistent assignment via repeated broadcast-and-resolve rounds.
          </p>
        </div>

        {/* Score formula */}
        <div className="rounded border border-[var(--border)] bg-[#060d1f] p-2 font-mono text-[9px] text-[var(--cyan)]/80 mb-2.5">
          <span className="text-[var(--muted-foreground)]">score</span>(i,j) = <span className="text-[var(--amber)]">α</span>·sev<sub>j</sub> − <span className="text-[var(--cyan)]">β</span>·dist(τ<sub>i</sub>,d<sub>j</sub>) − <span className="text-green-400">γ</span>·overlap(d<sub>j</sub>)<br/>
          <span className="text-[var(--muted-foreground)] mt-1 block">α={weights.severity.toFixed(2)}  β={weights.fuel.toFixed(2)}  γ={weights.overlap.toFixed(2)}</span>
        </div>

        {/* Phase trace */}
        <div className="space-y-2">
          {CBBA_PHASES.map((phase, idx) => {
            const phaseIdx = algoStatus === "IDLE" ? -1 : algoStatus === "CONVERGING" ? Math.floor((cbbaIteration / 12) * 5) : 5;
            const done = idx < phaseIdx;
            const active = idx === phaseIdx;
            const Icon = phase.icon;
            return (
              <div key={phase.id} className={`flex gap-2 rounded p-1.5 transition-colors ${
                active ? "bg-[var(--cyan)]/8 border border-[var(--cyan)]/25" :
                done   ? "opacity-60" : "opacity-30"
              }`}>
                <div className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-sm ${
                  done   ? "bg-[var(--success)]/20 text-[var(--success)]" :
                  active ? "bg-[var(--cyan)]/20 text-[var(--cyan)]" :
                  "bg-[var(--secondary)] text-[var(--muted-foreground)]"
                }`}>
                  <Icon className="h-2.5 w-2.5" />
                </div>
                <div>
                  <p className={`font-semibold leading-tight ${active ? "text-[var(--cyan)]" : done ? "text-[var(--success)]" : "text-[var(--muted-foreground)]"}`}>
                    {phase.label}
                  </p>
                  <p className="mt-0.5 text-[9px] leading-relaxed text-[var(--muted-foreground)]">{phase.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live convergence stats */}
        {(algoStatus !== "IDLE" || cbba) && (
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[var(--border)] pt-2.5">
            <StatPill label="Iteration" value={String(cbbaIteration).padStart(2, "0")} color="cyan" />
            <StatPill label="Conv. Time" value={cbba ? `${cbba.convergenceMs}ms` : "—"} color="success" />
          </div>
        )}
      </CollapsibleSection>

      {/* ── Pending Approval ── */}
      {pendingApproval && (
        <div className="rounded border border-[var(--amber)]/40 bg-[var(--amber)]/5 p-2.5">
          <p className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
            CBBA proposed a new plan. Approve to commit satellite assignments.
          </p>
          <div className="mt-2 flex gap-2">
            <button onClick={onApprove} className="flex-1 rounded-sm bg-[var(--success)]/20 px-2 py-1.5 text-[11px] font-semibold text-[var(--success)] ring-1 ring-[var(--success)]/40 hover:bg-[var(--success)]/30">
              <Check className="mr-1 inline h-3 w-3" /> APPROVE
            </button>
            <button onClick={onReject} className="rounded-sm bg-[var(--secondary)] px-2 py-1.5 text-[11px] font-semibold text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)]">
              Override
            </button>
          </div>
        </div>
      )}

      {/* ── Action Plans per Disaster ── */}
      <CollapsibleSection
        id="action" title="Disaster Action Plans" icon={<MapPin className="h-3 w-3 text-[var(--amber)]" />}
        open={openSection === "action"} onToggle={() => toggle("action")}
      >
        {disasters.length === 0 && (
          <p className="text-[10px] text-[var(--muted-foreground)]">No active disasters</p>
        )}
        {disasters.map((dis) => {
          const dtype = getDisasterType(dis);
          const plan = RESPONSE_PLANS[dtype] ?? RESPONSE_PLANS.flood;
          const assignedSats = satellites.filter((s) => s.task === dis.id && s.status !== "DEAD");
          const isOpen = openDisaster === dis.id;
          const totalPersonnel = plan.personnel.medical + plan.personnel.rescue + plan.personnel.logistics + plan.personnel.comms;

          return (
            <div key={dis.id} className="mb-2 rounded border border-[var(--border)] overflow-hidden">
              {/* Header */}
              <button
                className="w-full flex items-center justify-between p-2 text-left hover:bg-[var(--secondary)] transition-colors"
                onClick={() => setOpenDisaster(isOpen ? null : dis.id)}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ background: plan.color }} />
                  <span className="font-semibold text-[var(--foreground)] truncate max-w-[140px]">{dis.country.split(",")[0]}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="metric-num text-[9px] text-[var(--cyan)]">{assignedSats.length} SATs</span>
                  {isOpen ? <ChevronDown className="h-3 w-3 text-[var(--muted-foreground)]" /> : <ChevronRight className="h-3 w-3 text-[var(--muted-foreground)]" />}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-[var(--border)] bg-[var(--background)]/40 p-2.5 space-y-3">
                  {/* Type + phase */}
                  <div className="flex items-center justify-between">
                    <span className="metric-num rounded-sm px-1.5 py-0.5 text-[8px] font-bold" style={{ background: `${plan.color}20`, color: plan.color, border: `1px solid ${plan.color}40` }}>
                      {plan.typeLabel}
                    </span>
                    <span className="metric-num text-[9px] text-[var(--muted-foreground)]">SEV {dis.severityLevel}/5</span>
                  </div>

                  <div className="rounded bg-[var(--secondary)]/60 px-2 py-1.5">
                    <p className="text-[9px] text-[var(--muted-foreground)] mb-0.5">PRIMARY PHASE</p>
                    <p className="font-semibold text-[var(--foreground)]">{plan.phase}</p>
                  </div>

                  {/* ETA timeline */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Clock className="h-2.5 w-2.5" />Response Timeline</p>
                    <div className="flex gap-1">
                      <TimePhase label="ALERT" eta={plan.eta.alert} color="var(--danger)" />
                      <TimePhase label="DEPLOY" eta={plan.eta.deploy} color="var(--amber)" />
                      <TimePhase label="FULL OPS" eta={plan.eta.full} color="var(--success)" />
                    </div>
                  </div>

                  {/* Teams */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Users className="h-2.5 w-2.5" />Response Teams</p>
                    <div className="space-y-1.5">
                      {plan.teams.map((team) => (
                        <div key={team.name} className="flex items-start gap-1.5">
                          <span className="metric-num mt-0.5 h-4 w-4 flex-shrink-0 rounded-sm bg-[var(--secondary)] text-center text-[8px] leading-4 text-[var(--foreground)]">
                            ×{team.count}
                          </span>
                          <div>
                            <p className="font-semibold leading-tight text-[var(--foreground)]">{team.name}</p>
                            <p className="text-[9px] text-[var(--muted-foreground)]">{team.role}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Personnel breakdown */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Shield className="h-2.5 w-2.5" />Personnel Allocation</p>
                    <p className="mb-2 text-[10px]">
                      <span className="metric-num text-sm font-bold text-[var(--foreground)]">{totalPersonnel}</span>
                      <span className="text-[var(--muted-foreground)]"> total personnel</span>
                    </p>
                    <div className="space-y-1">
                      <PersonnelBar label="Medical" count={plan.personnel.medical} total={totalPersonnel} color="#FF4D6D" />
                      <PersonnelBar label="Rescue" count={plan.personnel.rescue} total={totalPersonnel} color="#4ECDC4" />
                      <PersonnelBar label="Logistics" count={plan.personnel.logistics} total={totalPersonnel} color="#FFE66D" />
                      <PersonnelBar label="Comms" count={plan.personnel.comms} total={totalPersonnel} color="var(--cyan)" />
                    </div>
                  </div>

                  {/* Equipment */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Package className="h-2.5 w-2.5" />Equipment Deployment</p>
                    <div className="space-y-0.5">
                      {plan.equipment.map((e) => (
                        <div key={e} className="flex items-center gap-1.5">
                          <Truck className="h-2.5 w-2.5 flex-shrink-0 text-[var(--muted-foreground)]" />
                          <span className="text-[10px] text-[var(--muted-foreground)]">{e}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Supplies */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Package className="h-2.5 w-2.5" />Supply Requirements</p>
                    <div className="grid grid-cols-2 gap-1">
                      <SupplyCell label="Water (L)" val={plan.supplies.water.toLocaleString()} />
                      <SupplyCell label="Food packs" val={plan.supplies.food.toLocaleString()} />
                      <SupplyCell label="Tents" val={plan.supplies.tents.toLocaleString()} />
                      <SupplyCell label="Med kits" val={plan.supplies.medkits.toLocaleString()} />
                    </div>
                  </div>

                  {/* Assigned satellites */}
                  <div>
                    <p className="section-label flex items-center gap-1 mb-1.5"><Radio className="h-2.5 w-2.5 text-[var(--cyan)]" />Assigned Satellites</p>
                    {assignedSats.length === 0 ? (
                      <p className="text-[10px] text-[var(--muted-foreground)]">None assigned yet</p>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {assignedSats.map((s) => (
                          <span key={s.id} className="metric-num rounded-sm bg-[var(--cyan)]/10 px-1.5 py-0.5 text-[9px] text-[var(--cyan)] ring-1 ring-[var(--cyan)]/30">
                            {s.id} · {s.fuelPct}% fuel
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </CollapsibleSection>

      {/* ── Priority Weights ── */}
      <CollapsibleSection
        id="weights" title="Priority Weights" icon={<Sliders className="h-3 w-3" />}
        open={openSection === "weights"} onToggle={() => toggle("weights")}
      >
        <div className="mb-2 rounded border border-[var(--border)] bg-[var(--background)]/60 px-2 py-1.5">
          <p className="text-[9px] leading-relaxed text-[var(--muted-foreground)]">
            <span className="text-[var(--amber)]">α</span> weights disaster severity.&nbsp;
            <span className="text-[var(--cyan)]">β</span> penalises fuel expenditure.&nbsp;
            <span className="text-green-400">γ</span> penalises coverage overlap.
          </p>
        </div>
        <div className="space-y-3">
          <WeightSlider label="α  Disaster Severity" value={weights.severity} color="var(--amber)" onChange={(v) => setWeights({ ...weights, severity: v })} />
          <WeightSlider label="β  Fuel Cost Penalty" value={weights.fuel} color="var(--cyan)" onChange={(v) => setWeights({ ...weights, fuel: v })} />
          <WeightSlider label="γ  Coverage Overlap" value={weights.overlap} color="#86efac" onChange={(v) => setWeights({ ...weights, overlap: v })} />
        </div>
      </CollapsibleSection>

      {/* ── Auto Mode ── */}
      <section className="rounded border border-[var(--border)] bg-[var(--card)] p-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="section-label">Auto Mode</h3>
            <p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
              {autoMode ? "CBBA runs automatically on each alert" : "Plans require operator approval"}
            </p>
          </div>
          <Switch checked={autoMode} onCheckedChange={setAutoMode} />
        </div>
      </section>

      {/* Info footer */}
      <div className="flex items-center gap-1 px-1 pb-1">
        <Info className="h-2.5 w-2.5 flex-shrink-0 text-[var(--muted-foreground)]" />
        <p className="text-[9px] leading-relaxed text-[var(--muted-foreground)]">
          CBBA converges in O(n²) comms rounds. Byzantine fault-tolerant for up to ⌊(n−1)/3⌋ failures.
        </p>
      </div>
    </aside>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function CollapsibleSection({
  id, title, icon, open, onToggle, accent = false, children,
}: {
  id: string; title: string; icon: React.ReactNode; open: boolean; onToggle: () => void;
  accent?: boolean; children: React.ReactNode;
}) {
  return (
    <section className={`rounded border bg-[var(--card)] overflow-hidden ${accent ? "border-[var(--cyan)]/30" : "border-[var(--border)]"}`}>
      <button
        className={`flex w-full items-center justify-between p-2.5 text-left hover:bg-[var(--secondary)] transition-colors ${accent ? "text-[var(--cyan)]" : ""}`}
        onClick={onToggle}
      >
        <h3 className="section-label flex items-center gap-1.5">{icon}{title}</h3>
        {open
          ? <ChevronDown className="h-3 w-3 text-[var(--muted-foreground)]" />
          : <ChevronRight className="h-3 w-3 text-[var(--muted-foreground)]" />
        }
      </button>
      {open && <div className="border-t border-[var(--border)] p-2.5">{children}</div>}
    </section>
  );
}

function Row({ label, value, valueClass = "" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[var(--muted-foreground)]">{label}</span>
      <span className={`metric-num font-semibold ${valueClass || "text-[var(--foreground)]"}`}>{value}</span>
    </div>
  );
}

function StatPill({ label, value, color }: { label: string; value: string; color: "cyan" | "success" | "amber" }) {
  const cls = color === "cyan" ? "text-[var(--cyan)] bg-[var(--cyan)]/10 ring-[var(--cyan)]/25" :
              color === "success" ? "text-[var(--success)] bg-[var(--success)]/10 ring-[var(--success)]/25" :
              "text-[var(--amber)] bg-[var(--amber)]/10 ring-[var(--amber)]/25";
  return (
    <div className={`rounded p-2 text-center ring-1 ${cls}`}>
      <p className="metric-num text-sm font-bold">{value}</p>
      <p className="mt-0.5 text-[9px] opacity-70">{label}</p>
    </div>
  );
}

function TimePhase({ label, eta, color }: { label: string; eta: string; color: string }) {
  return (
    <div className="flex-1 rounded p-1.5 text-center" style={{ background: `color-mix(in srgb, ${color} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)` }}>
      <p className="metric-num text-[8px] font-bold" style={{ color }}>{label}</p>
      <p className="mt-0.5 text-[9px] text-[var(--foreground)]">{eta}</p>
    </div>
  );
}

function PersonnelBar({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const pct = (count / total) * 100;
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 text-[9px] text-[var(--muted-foreground)]">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-[var(--secondary)] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="metric-num w-6 text-right text-[10px]" style={{ color }}>{count}</span>
    </div>
  );
}

function SupplyCell({ label, val }: { label: string; val: string }) {
  return (
    <div className="rounded bg-[var(--secondary)]/50 px-2 py-1.5">
      <p className="text-[9px] text-[var(--muted-foreground)]">{label}</p>
      <p className="metric-num font-semibold text-[var(--foreground)]">{val}</p>
    </div>
  );
}

function WeightSlider({ label, value, color, onChange }: { label: string; value: number; color: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[10px]">
        <span className="text-[var(--muted-foreground)]">{label}</span>
        <span className="metric-num" style={{ color }}>{value.toFixed(2)}</span>
      </div>
      <Slider value={[value]} min={0} max={1} step={0.05} onValueChange={([v]) => onChange(v)} />
    </div>
  );
}
