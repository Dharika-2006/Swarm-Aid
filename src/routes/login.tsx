import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { Satellite as SatIcon, Lock, Mail, Eye, EyeOff, AlertTriangle } from "lucide-react";
import { login, DEMO_EMAIL, DEMO_PASSWORD, isAuthenticated } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "SwarmAid — Operator Login" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated()) navigate({ to: "/dashboard" });
  }, [navigate]);

  // Star field canvas
  useEffect(() => {
    const canvas = canvasRef.current!;
    let W = (canvas.width = window.innerWidth);
    let H = (canvas.height = window.innerHeight);
    const ctx = canvas.getContext("2d")!;

    const stars = Array.from({ length: 180 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 0.2 + Math.random() * 1.1,
      a: 0.15 + Math.random() * 0.75,
      phase: Math.random() * Math.PI * 2,
      freq: 0.3 + Math.random() * 1.2,
    }));

    let frame = 0;
    let animId = 0;

    const draw = () => {
      frame++;
      ctx.clearRect(0, 0, W, H);

      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#000008");
      bg.addColorStop(0.6, "#00091C");
      bg.addColorStop(1, "#000D30");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Nebula
      const neb = ctx.createRadialGradient(W * 0.2, H * 0.3, 0, W * 0.2, H * 0.3, W * 0.5);
      neb.addColorStop(0, "rgba(40,0,80,0.18)");
      neb.addColorStop(0.5, "rgba(20,0,60,0.07)");
      neb.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);

      const neb2 = ctx.createRadialGradient(W * 0.8, H * 0.7, 0, W * 0.8, H * 0.7, W * 0.4);
      neb2.addColorStop(0, "rgba(0,30,80,0.2)");
      neb2.addColorStop(0.5, "rgba(0,15,50,0.07)");
      neb2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H);

      // Stars
      const t = frame / 60;
      stars.forEach((s) => {
        const tw = 0.55 + 0.45 * Math.sin(t * s.freq + s.phase);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(s.a * tw).toFixed(2)})`;
        ctx.fill();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    await new Promise((r) => setTimeout(r, 900));
    if (login(email, password)) {
      navigate({ to: "/dashboard" });
    } else {
      setError("Invalid credentials. Use the demo credentials below.");
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError("");
  };

  return (
    <div className="login-root">
      <canvas ref={canvasRef} className="login-canvas" />

      {/* Glow orb */}
      <div className="login-glow-orb" />

      {/* Card */}
      <div className="login-card">
        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-icon">
            <SatIcon className="h-5 w-5 text-[var(--cyan)]" />
          </div>
          <div>
            <div className="login-logo-text">
              SWARM<span>AID</span>
            </div>
            <div className="login-logo-sub">MISSION CONTROL ACCESS</div>
          </div>
        </div>

        <div className="login-divider" />

        {/* Scanline accent */}
        <div className="login-scanline" />

        {/* Form */}
        <form onSubmit={handleSubmit} className="login-form">
          <div className="login-field">
            <label htmlFor="login-email" className="login-label">
              OPERATOR ID
            </label>
            <div className="login-input-wrap">
              <Mail className="login-input-icon h-4 w-4" />
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@swarmaid.io"
                className="login-input"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="login-field">
            <label htmlFor="login-pw" className="login-label">
              ACCESS KEY
            </label>
            <div className="login-input-wrap">
              <Lock className="login-input-icon h-4 w-4" />
              <input
                id="login-pw"
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="login-input"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="login-pw-toggle"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="login-error">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="login-btn">
            {loading ? (
              <span className="login-btn-loading">
                <span className="login-spinner" />
                AUTHENTICATING…
              </span>
            ) : (
              "AUTHENTICATE"
            )}
          </button>
        </form>

        {/* Demo credentials */}
        <button onClick={fillDemo} className="login-demo-btn" type="button">
          <span className="login-demo-label">↳ DEMO CREDENTIALS</span>
          <span className="login-demo-cred">{DEMO_EMAIL} · {DEMO_PASSWORD}</span>
        </button>

        <div className="login-footer">
          <span>SwarmAid v0.1</span>
          <span className="login-footer-dot" />
          <span>RESTRICTED SYSTEM ACCESS</span>
        </div>
      </div>
    </div>
  );
}
