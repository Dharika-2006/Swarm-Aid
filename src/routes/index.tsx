import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Satellite as SatIcon } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SwarmAid — Satellite Swarm Coordination" },
      { name: "description", content: "Real-time satellite swarm coordination system for disaster relief." },
    ],
  }),
  component: LandingPage,
});

// ─── Globe config ──────────────────────────────────────────────────────────────
const LAT_CENTER = 8;   // degrees N (view tilt — see more of Northern hemisphere)
const LONG_CENTER = 58; // degrees E (center on India/Middle East/Africa region)

// City/population lights [lat, lng]
const CITY_LIGHTS: [number, number][] = [
  [40.7, -74.0], [51.5, -0.1], [48.9, 2.3], [52.5, 13.4],
  [55.7, 37.6], [28.6, 77.2], [31.2, 121.5], [35.7, 139.7],
  [37.5, 126.9], [22.3, 114.2], [1.4, 103.8], [-33.9, 151.2],
  [-23.5, -46.6], [19.4, -99.1], [34.0, -118.2], [41.9, 12.5],
  [59.9, 30.3], [25.2, 55.3], [30.0, 31.2], [-26.2, 28.0],
  [24.7, 46.7], [39.9, 116.4], [13.7, 100.5], [33.9, 35.5],
  [41.0, 29.0], [45.4, 9.2], [50.0, 14.4], [47.4, 8.5],
  [43.3, 5.4], [38.7, -9.1], [40.4, -3.7], [-34.6, -58.4],
  [6.4, 2.4], [-1.3, 36.8], [15.6, 32.5], [23.7, 90.4],
  [17.4, 78.5], [12.9, 77.6], [19.1, 72.9], [22.5, 88.4],
  [6.9, 79.9], [7.9, 98.4], [18.0, 102.6], [10.8, 106.7],
  [3.1, 101.7], [14.1, 121.0], [-7.2, 112.7], [-6.9, 107.6],
  [32.1, 34.8], [31.8, 35.2], [44.8, 20.5], [47.5, 19.1],
  [48.2, 16.4], [50.1, 14.4], [53.9, 27.6], [56.9, 24.1],
  [59.4, 24.7], [60.2, 25.0], [57.0, 9.9], [55.7, 12.6],
  [51.9, 4.5], [50.8, 4.4], [48.9, 8.7], [53.6, 10.0],
  [52.4, 16.9], [54.4, 18.6], [50.3, 30.3], [47.0, 28.9],
];

// Disaster/event nodes for arc connections
const NODES = [
  { lat: 37.2, lng: 38.0 },   // Turkey EQ (0)
  { lat: 15.5, lng: 88.0 },   // Bay of Bengal (1)
  { lat: 26.2, lng: 92.9 },   // Assam Flood (2)
  { lat: 35.7, lng: 139.7 },  // Tokyo (3)
  { lat: 28.6, lng: 77.2 },   // Delhi (4)
  { lat: -8.0, lng: 115.0 },  // Indonesia (5)
  { lat: 1.4, lng: 103.8 },   // Singapore (6)
  { lat: 3.1, lng: 101.7 },   // Kuala Lumpur (7)
];

interface Arc {
  from: number; to: number;
  color: string; prog: number; speed: number;
}

const INITIAL_ARCS: Arc[] = [
  { from: 0, to: 1, color: "#FF3A00", prog: 0.0,  speed: 0.0028 },
  { from: 1, to: 2, color: "#FF5500", prog: 0.32, speed: 0.0033 },
  { from: 0, to: 4, color: "#FF2200", prog: 0.58, speed: 0.0025 },
  { from: 3, to: 1, color: "#FF6600", prog: 0.75, speed: 0.003  },
  { from: 5, to: 2, color: "#FF4400", prog: 0.14, speed: 0.003  },
  { from: 6, to: 4, color: "#FF3300", prog: 0.5,  speed: 0.0022 },
];

// ─── Great-circle interpolation (spherical linear interpolation) ───────────────
function slerp(lat1: number, lng1: number, lat2: number, lng2: number, t: number) {
  const toRad = Math.PI / 180;
  const p1 = lat1 * toRad, l1 = lng1 * toRad;
  const p2 = lat2 * toRad, l2 = lng2 * toRad;
  const v1 = [Math.cos(p1) * Math.cos(l1), Math.cos(p1) * Math.sin(l1), Math.sin(p1)];
  const v2 = [Math.cos(p2) * Math.cos(l2), Math.cos(p2) * Math.sin(l2), Math.sin(p2)];
  const dot = Math.min(1, Math.max(-1, v1[0]*v2[0] + v1[1]*v2[1] + v1[2]*v2[2]));
  const angle = Math.acos(dot);
  if (angle < 1e-6) return { lat: lat1, lng: lng1 };
  const sA = Math.sin(angle);
  const A = Math.sin((1 - t) * angle) / sA;
  const B = Math.sin(t * angle) / sA;
  const x = A * v1[0] + B * v2[0];
  const y = A * v1[1] + B * v2[1];
  const z = A * v1[2] + B * v2[2];
  return {
    lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / toRad,
    lng: Math.atan2(y, x) / toRad,
  };
}

function LandingPage() {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let W = (canvas.width = window.innerWidth);
    let H = (canvas.height = window.innerHeight);
    const ctx = canvas.getContext("2d")!;

    // Globe geometry — positioned at lower center, partially clipped
    const R = Math.min(W * 0.54, H * 0.64);
    const CX = W / 2;
    const CY = H * 0.73 + R * 0.2;

    // Pre-generate stars
    const stars = Array.from({ length: 300 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 0.2 + Math.random() * 1.3,
      a: 0.15 + Math.random() * 0.85,
      phase: Math.random() * Math.PI * 2,
      freq: 0.3 + Math.random() * 1.6,
    }));

    // Mutable arc state
    const arcs: Arc[] = INITIAL_ARCS.map((a) => ({ ...a }));

    // ── Project lat/lng → screen coords on rotating globe ──────────────────────
    const project = (lat: number, lng: number, rot: number) => {
      const toRad = Math.PI / 180;
      const phi = lat * toRad;
      const lam = (lng - LONG_CENTER + rot) * toRad;
      // 3D point on unit sphere (x=east, y=north, z=toward viewer)
      const x = Math.cos(phi) * Math.sin(lam);
      const y = Math.sin(phi);
      const z = Math.cos(phi) * Math.cos(lam);
      // Apply latitude tilt (view from slightly above equator)
      const tilt = LAT_CENTER * toRad;
      const y2 = y * Math.cos(tilt) - z * Math.sin(tilt);
      const z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
      return { x: CX + x * R, y: CY - y2 * R, z: z2 };
    };

    let globeRot = 0; // degrees
    let frame = 0;
    let animId = 0;

    const draw = () => {
      frame++;
      globeRot = (globeRot + 0.055) % 360;
      const tSec = frame / 60;

      ctx.clearRect(0, 0, W, H);

      // ── Deep space background ────────────────────────────────────────────────
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0,   "#000008");
      bgGrad.addColorStop(0.5, "#00071A");
      bgGrad.addColorStop(1,   "#000E35");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Nebula glow (purple upper-right)
      const neb1 = ctx.createRadialGradient(W * 0.72, H * 0.22, 0, W * 0.72, H * 0.22, W * 0.6);
      neb1.addColorStop(0,   "rgba(55, 0, 110, 0.18)");
      neb1.addColorStop(0.45,"rgba(25, 0, 70,  0.07)");
      neb1.addColorStop(1,   "rgba(0,0,0,0)");
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, W, H);

      // Nebula glow (blue lower-left)
      const neb2 = ctx.createRadialGradient(W * 0.2, H * 0.65, 0, W * 0.2, H * 0.65, W * 0.45);
      neb2.addColorStop(0,   "rgba(0, 30, 90, 0.22)");
      neb2.addColorStop(0.5, "rgba(0, 15, 55, 0.08)");
      neb2.addColorStop(1,   "rgba(0,0,0,0)");
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H);

      // ── Stars ────────────────────────────────────────────────────────────────
      stars.forEach((s) => {
        const tw = 0.55 + 0.45 * Math.sin(tSec * s.freq + s.phase);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(s.a * tw).toFixed(2)})`;
        ctx.fill();
      });

      // ── Earth sphere ─────────────────────────────────────────────────────────
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.clip();

      // ── Ocean base — two-tone: lit (facing sun) vs dark (night side) ─────────
      const oceanGrad = ctx.createRadialGradient(
        CX - R * 0.28, CY - R * 0.22, R * 0.05,
        CX + R * 0.12, CY + R * 0.18, R * 1.05,
      );
      oceanGrad.addColorStop(0,    "#1b6fa8");   // shallow-lit ocean
      oceanGrad.addColorStop(0.2,  "#0d4a7a");   // mid ocean
      oceanGrad.addColorStop(0.5,  "#061e45");   // deep water
      oceanGrad.addColorStop(0.78, "#030d26");   // dark ocean / night
      oceanGrad.addColorStop(1,    "#010716");   // deep night terminator
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

      // ── Continent landmass patches ────────────────────────────────────────────
      // Each entry: [lat, lng, radiusX_fraction, radiusY_fraction, rotation_deg]
      // Colors cycle from sunlit side (greenish) to shadow (dark olive)
      const LANDMASSES = [
        // North America
        { lat: 48, lng: -100, rx: 0.28, ry: 0.22 },
        // Greenland
        { lat: 72, lng: -42,  rx: 0.09, ry: 0.10 },
        // Central America
        { lat: 18, lng: -90,  rx: 0.06, ry: 0.06 },
        // South America
        { lat: -15, lng: -56, rx: 0.18, ry: 0.26 },
        // Europe (West)
        { lat: 52, lng: 12,   rx: 0.12, ry: 0.10 },
        // Scandinavia
        { lat: 65, lng: 18,   rx: 0.07, ry: 0.11 },
        // Africa
        { lat: 8,  lng: 22,   rx: 0.22, ry: 0.32 },
        // Arabian Peninsula
        { lat: 24, lng: 45,   rx: 0.09, ry: 0.12 },
        // Indian Subcontinent
        { lat: 21, lng: 79,   rx: 0.10, ry: 0.13 },
        // Asia (main body)
        { lat: 45, lng: 90,   rx: 0.40, ry: 0.28 },
        // Southeast Asia archipelago
        { lat:  5, lng: 115,  rx: 0.10, ry: 0.08 },
        // Korea / Japan
        { lat: 36, lng: 134,  rx: 0.06, ry: 0.08 },
        // Australia
        { lat: -27, lng: 133, rx: 0.17, ry: 0.13 },
        // New Zealand
        { lat: -42, lng: 172, rx: 0.04, ry: 0.07 },
        // Antarctica (partial)
        { lat: -75, lng: 0,   rx: 0.45, ry: 0.12 },
      ];

      LANDMASSES.forEach(({ lat, lng, rx, ry }) => {
        const p = project(lat, lng, globeRot);
        if (p.z < 0) return;   // on the far side — skip

        // Lit fraction (1 = fully facing viewer, dims towards limb)
        const litFrac = Math.min(1, (p.z + 0.1) * 1.1);

        // Land color: green-olive on sunlit side → dark olive on shadow side
        const r = Math.round(18 + litFrac * 38);
        const g = Math.round(52 + litFrac * 52);
        const bv = Math.round(14 + litFrac * 18);
        const alpha = 0.82 * litFrac + 0.12;

        const rPx = R * rx;
        const ryPx = R * ry;
        const maxR = Math.max(rPx, ryPx);

        // Draw as a native ellipse — no ctx.scale needed
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rPx, ryPx, 0, 0, Math.PI * 2);
        // Use a radial gradient centered at the ellipse centre
        const landGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, maxR);
        landGrad.addColorStop(0,    `rgba(${r},${g},${bv},${alpha.toFixed(2)})`);
        landGrad.addColorStop(0.6,  `rgba(${Math.round(r*0.65)},${Math.round(g*0.65)},${Math.round(bv*0.65)},${(alpha*0.45).toFixed(2)})`);
        landGrad.addColorStop(1,    "rgba(0,0,0,0)");
        ctx.fillStyle = landGrad;
        ctx.fill();
        ctx.restore();
      });


      // ── Latitude grid lines (subtle) ─────────────────────────────────────────
      ctx.lineWidth = 0.4;
      for (let lat = -80; lat <= 80; lat += 20) {
        ctx.beginPath();
        ctx.strokeStyle = lat === 0
          ? "rgba(100,200,255,0.12)"
          : "rgba(80,150,255,0.045)";
        let mv = true;
        for (let lng = -180; lng <= 182; lng += 3) {
          const p = project(lat, lng, globeRot);
          if (p.z < 0) { mv = true; continue; }
          if (mv) { ctx.moveTo(p.x, p.y); mv = false; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // ── Longitude grid lines ──────────────────────────────────────────────────
      for (let lng = 0; lng < 360; lng += 20) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(80,150,255,0.038)";
        let mv = true;
        for (let lat = -90; lat <= 90; lat += 3) {
          const p = project(lat, lng, globeRot);
          if (p.z < 0) { mv = true; continue; }
          if (mv) { ctx.moveTo(p.x, p.y); mv = false; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // ── City lights ───────────────────────────────────────────────────────────
      CITY_LIGHTS.forEach(([lat, lng]) => {
        const p = project(lat, lng, globeRot);
        if (p.z < 0.04) return;
        const alpha =
          Math.min(1, (p.z - 0.04) * 3.5) *
          (0.7 + 0.3 * Math.sin(tSec * 1.8 + lat * 0.28 + lng * 0.18));
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 5.5);
        gr.addColorStop(0,    `rgba(255,235,160,${alpha.toFixed(2)})`);
        gr.addColorStop(0.45, `rgba(255,170,60,${(alpha * 0.45).toFixed(2)})`);
        gr.addColorStop(1,    "rgba(0,0,0,0)");
        ctx.fillStyle = gr;
        ctx.fillRect(p.x - 5.5, p.y - 5.5, 11, 11);
      });

      // ── Day/Night terminator vignette (right-side shadow) ────────────────────
      const terminator = ctx.createLinearGradient(CX - R, 0, CX + R, 0);
      terminator.addColorStop(0,    "rgba(0,0,0,0)");
      terminator.addColorStop(0.52, "rgba(0,0,0,0)");
      terminator.addColorStop(0.72, "rgba(0,0,10,0.45)");
      terminator.addColorStop(1,    "rgba(0,0,8,0.80)");
      ctx.fillStyle = terminator;
      ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

      // ── Specular ocean glint (upper-left) ────────────────────────────────────
      const spec = ctx.createRadialGradient(
        CX - R * 0.38, CY - R * 0.32, 0,
        CX - R * 0.08, CY - R * 0.08, R * 0.6,
      );
      spec.addColorStop(0,    "rgba(140,210,255,0.20)");
      spec.addColorStop(0.45, "rgba(60,140,240,0.06)");
      spec.addColorStop(1,    "rgba(0,0,0,0)");
      ctx.fillStyle = spec;
      ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

      ctx.restore(); // end sphere clip


      // ── Atmosphere glow ring ─────────────────────────────────────────────────
      const atm = ctx.createRadialGradient(CX, CY, R * 0.965, CX, CY, R * 1.2);
      atm.addColorStop(0,    "rgba(55, 170, 255, 0.52)");
      atm.addColorStop(0.3,  "rgba(25, 110, 230, 0.22)");
      atm.addColorStop(0.65, "rgba(10, 55,  190, 0.07)");
      atm.addColorStop(1,    "rgba(0, 0, 0, 0)");
      ctx.fillStyle = atm;
      ctx.beginPath();
      ctx.arc(CX, CY, R * 1.2, 0, Math.PI * 2);
      ctx.fill();

      // ── Arc lines (great-circle paths with glow) ─────────────────────────────
      arcs.forEach((arc) => {
        arc.prog = (arc.prog + arc.speed) % 1.25;
        const t = Math.min(1, arc.prog);
        if (t <= 0.005) return;

        const from = NODES[arc.from];
        const to   = NODES[arc.to];
        const N    = 72;

        // Compute projected points along the great-circle path
        const pts = Array.from({ length: N + 1 }, (_, i) => {
          const mid = slerp(from.lat, from.lng, to.lat, to.lng, (i / N) * t);
          return project(mid.lat, mid.lng, globeRot);
        });

        // Parse color once
        const hex = arc.color.slice(1);
        const rc = parseInt(hex.slice(0, 2), 16);
        const gc = parseInt(hex.slice(2, 4), 16);
        const bc = parseInt(hex.slice(4, 6), 16);

        // Outer glow pass
        ctx.save();
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.globalAlpha = 0.13;
        ctx.shadowColor = arc.color;
        ctx.shadowBlur = 22;
        ctx.strokeStyle = arc.color;
        ctx.beginPath();
        let mv = true;
        pts.forEach((p) => {
          if (p.z < -0.06) { mv = true; return; }
          if (mv) { ctx.moveTo(p.x, p.y); mv = false; }
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();

        // Core bright line — draw per-segment with opacity gradient (dim tail → bright head)
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          if (a.z < -0.06 || b.z < -0.06) continue;
          if (Math.abs(a.x - b.x) > R * 0.6) continue; // skip antimeridian wrap
          const frac = i / pts.length;
          ctx.save();
          ctx.lineWidth = 1.8;
          ctx.lineCap = "round";
          ctx.globalAlpha = 0.25 + frac * 0.72;
          ctx.shadowColor = arc.color;
          ctx.shadowBlur = 10 + frac * 8;
          ctx.strokeStyle = `rgb(${rc},${gc},${bc})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
        }

        // Moving head dot
        if (arc.prog < 1.12) {
          const validPts = pts.filter((p) => p.z > -0.06);
          if (validPts.length > 0) {
            const head = validPts[validPts.length - 1];
            ctx.save();
            ctx.beginPath();
            ctx.arc(head.x, head.y, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = "#FFFFFF";
            ctx.shadowColor = arc.color;
            ctx.shadowBlur = 28;
            ctx.fill();
            ctx.restore();
          }
        }
      });

      // ── Disaster node markers ────────────────────────────────────────────────
      NODES.slice(0, 3).forEach((node, ni) => {
        const p = project(node.lat, node.lng, globeRot);
        if (p.z < 0.04) return;
        const pulse = ((tSec * 1.4) + ni * 0.45) % 1;

        // Pulsing ring
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + pulse * 16, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,70,20,${(1 - pulse) * 0.55})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        // Core dot
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,80,30,0.9)";
        ctx.shadowColor = "#FF4400";
        ctx.shadowBlur = 18;
        ctx.fill();
        ctx.restore();
      });

      animId = requestAnimationFrame(draw);
    };

    draw();

    const onResize = () => {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const utcStr =
    time.toISOString().slice(0, 10) +
    " · " +
    time.toISOString().slice(11, 19) +
    " UTC";

  return (
    <div className="landing-root">
      {/* Canvas globe */}
      <canvas ref={canvasRef} className="landing-canvas" suppressHydrationWarning />

      {/* HUD frame overlay */}
      <div className="hud-frame" aria-hidden>
        {/* Corner brackets */}
        <div className="hud-corner hud-tl" />
        <div className="hud-corner hud-tr" />
        <div className="hud-corner hud-bl" />
        <div className="hud-corner hud-br" />

        {/* Top centre tech bar */}
        <div className="hud-topbar">
          <div className="hud-tb-line" />
          <div className="hud-tb-ticks">
            {Array.from({ length: 22 }, (_, i) => (
              <span
                key={i}
                className={`hud-tick${i === 10 || i === 11 ? " hud-tick-lg" : ""}`}
              />
            ))}
          </div>
          <div className="hud-tb-label">SYS · NOMINAL</div>
        </div>

        {/* Left data panel */}
        <div className="hud-side hud-side-l">
          <div className="hud-side-line" />
          <div className="hud-side-dots">
            {[0, 1, 2].map((i) => <span key={i} className="hud-dot" />)}
          </div>
          <div className="hud-side-dots hud-side-dots-wide">
            {[0, 1].map((i) => <span key={i} className="hud-dot-wide" />)}
          </div>
          <div className="hud-side-line" />
          <div className="hud-side-dots">
            {[0, 1, 2].map((i) => <span key={i} className="hud-dot" />)}
          </div>
        </div>

        {/* Right data panel */}
        <div className="hud-side hud-side-r">
          <div className="hud-side-line" />
          <div className="hud-side-dots">
            {[0, 1, 2].map((i) => <span key={i} className="hud-dot" />)}
          </div>
          <div className="hud-side-dots hud-side-dots-wide">
            {[0, 1].map((i) => <span key={i} className="hud-dot-wide" />)}
          </div>
          <div className="hud-side-line" />
          <div className="hud-side-dots">
            {[0, 1, 2].map((i) => <span key={i} className="hud-dot" />)}
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="landing-content">
        {/* Logo */}
        <div className="landing-logo-wrap">
          <div className="landing-logo-icon">
            <SatIcon className="h-5 w-5 text-[var(--cyan)]" />
          </div>
          <h1 className="landing-logo-text">
            SWARM<span className="landing-logo-accent">AID</span>
          </h1>
        </div>

        <p className="landing-tagline">REAL-TIME SATELLITE SWARM COORDINATION SYSTEM</p>
        <p className="landing-desc">
          Autonomous multi-agent disaster relief · CBBA consensus protocol · 6 orbital assets
        </p>

        <button
          id="landing-enter-btn"
          className="btn-enter"
          onClick={() => navigate({ to: "/login" })}
        >
          <span className="btn-enter-arrow">▶</span>
          ENTER MISSION CONTROL
        </button>

        {/* Live stat pills */}
        <div className="landing-stats">
          <div className="landing-stat">
            <span className="landing-stat-val">6</span>
            <span className="landing-stat-label">AGENTS ONLINE</span>
          </div>
          <div className="landing-stat-sep" />
          <div className="landing-stat">
            <span className="landing-stat-val" style={{ color: "var(--danger)" }}>2</span>
            <span className="landing-stat-label">ACTIVE EVENTS</span>
          </div>
          <div className="landing-stat-sep" />
          <div className="landing-stat">
            <span className="landing-stat-val" style={{ color: "var(--success)" }}>●</span>
            <span className="landing-stat-label">GDACS LIVE</span>
          </div>
        </div>
      </div>

      {/* Bottom status bar */}
      <div className="landing-statusbar">
        <span className="flex items-center gap-1.5">
          <span className="status-dot-green" />
          GDACS LINK · LIVE
        </span>
        <span className="metric-num opacity-50">SwarmAid v0.1</span>
        <span className="metric-num" suppressHydrationWarning>{utcStr}</span>
      </div>
    </div>
  );
}
