export type SatStatus = "IDLE" | "ASSIGNED" | "DEAD";
export type AlgoStatus = "IDLE" | "CONVERGING" | "ASSIGNED";

export interface Satellite {
  id: string;
  altitude: number; // km
  inclination: number; // deg
  fuelPct: number;
  status: SatStatus;
  task: string | null; // disaster id
  lat: number;
  lng: number;

  centerLat: number;
  centerLng: number;
  radiusLat: number; // ellipse rad in lat deg
  radiusLng: number; // ellipse rad in lng deg
  phase: number; // radians
  speed: number; // rad/sec
}

export interface Disaster {
  id: string;
  type: "earthquake" | "flood" | "cyclone";
  country: string;
  name: string;
  severity: string; // e.g. "M7.8" or "Cat 2"
  severityLevel: 1 | 2 | 3 | 4 | 5;
  lat: number;
  lng: number;
  occurredAt: number; // ms epoch
  isNew?: boolean;
}

export interface Assignment {
  satId: string;
  disasterId: string;
}

export interface CbbaResult {
  iterations: number;
  convergenceMs: number;
  assignments: Assignment[];
}

export const SEED_SATELLITES: Satellite[] = [
  { id: "SAT-01", altitude: 550, inclination: 53, fuelPct: 87, status: "IDLE", task: null,
    lat: 20, lng: 30, centerLat: 20, centerLng: 30, radiusLat: 35, radiusLng: 80, phase: 0.0, speed: 0.05 },
  { id: "SAT-02", altitude: 580, inclination: 45, fuelPct: 72, status: "IDLE", task: null,
    lat: 10, lng: 60, centerLat: 10, centerLng: 60, radiusLat: 30, radiusLng: 90, phase: 1.1, speed: 0.045 },
  { id: "SAT-03", altitude: 600, inclination: 60, fuelPct: 91, status: "IDLE", task: null,
    lat: 30, lng: 20, centerLat: 30, centerLng: 20, radiusLat: 40, radiusLng: 100, phase: 2.4, speed: 0.04 },
  { id: "SAT-04", altitude: 520, inclination: 97, fuelPct: 64, status: "IDLE", task: null,
    lat: 0, lng: 100, centerLat: 0, centerLng: 100, radiusLat: 50, radiusLng: 70, phase: 3.6, speed: 0.055 },
  { id: "SAT-05", altitude: 500, inclination: 35, fuelPct: 80, status: "IDLE", task: null,
    lat: -10, lng: 40, centerLat: -10, centerLng: 40, radiusLat: 25, radiusLng: 110, phase: 4.8, speed: 0.06 },
  { id: "SAT-06", altitude: 570, inclination: 52, fuelPct: 55, status: "IDLE", task: null,
    lat: 15, lng: 80, centerLat: 15, centerLng: 80, radiusLat: 35, radiusLng: 75, phase: 5.7, speed: 0.048 },
];

const now = Date.now();
export const SEED_DISASTERS: Disaster[] = [
  { id: "DIS-CYC-001", type: "cyclone", country: "Bay of Bengal", name: "Cyclone Vega",
    severity: "Cat 2", severityLevel: 3, lat: 15.5, lng: 88.0,
    occurredAt: now - 6 * 3600_000, isNew: true },
  { id: "DIS-FLD-001", type: "flood", country: "Assam, India", name: "Brahmaputra Flood",
    severity: "Sev 3", severityLevel: 3, lat: 26.2, lng: 92.9,
    occurredAt: now - 2 * 86400_000 },
];

export const TURKEY_REPLAY: Disaster = {
  id: "DIS-EQ-TR23", type: "earthquake", country: "Kahramanmaraş, Turkey",
  name: "Pazarcık Earthquake", severity: "M7.8", severityLevel: 5,
  lat: 37.2, lng: 38.0, occurredAt: new Date("2023-02-06T04:17:00Z").getTime(),
};

export function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const h = Math.floor(diff / 3600_000);
  if (h < 1) return `${Math.floor(diff / 60_000)}m ago`;
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}
