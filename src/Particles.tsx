import { useEffect, useRef } from "react";

// ── Tiny drifting stars ──────────────────────────────────────────────────────
interface Star {
  x: number; y: number;
  size: number;
  speedX: number; speedY: number;
  phase: number; twinkleSpeed: number; // smooth sine twinkle
  color: number; // index into STAR_COLORS / sprite arrays
}

// ── Glowing orbs (large, blurred) ───────────────────────────────────────────
interface Orb {
  x: number; y: number;
  radius: number;
  speedX: number; speedY: number;
  opacity: number; opacityDir: number;
  color: number; // index into ORB_COLORS / sprite arrays
}

// ── Shooting stars ───────────────────────────────────────────────────────────
interface Shoot {
  x: number; y: number;
  len: number;
  speed: number;
  angle: number;
  life: number; maxLife: number;
}

const STAR_COLORS  = ["255,255,255", "180,230,255", "140,200,255", "200,170,255"];
const ORB_COLORS   = ["0,200,255", "80,120,255", "120,80,255", "0,160,220"];

const STAR_COUNT = 160;
const ORB_COUNT  = 6;
const MAX_DPR    = 2;          // sharp on HiDPI without paying for 3x screens
const FRAME_MS   = 1000 / 60;  // all speeds below are tuned per 60 fps frame
const MAX_STEP   = 6;          // clamp catch-up after a pause (~100 ms)

function randBetween(a: number, b: number) { return a + Math.random() * (b - a); }

// Pre-rendered sprites: gradients are painted once, then copied with drawImage
function makeSprite(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) paint(g, size);
  return c;
}

function radialSprite(size: number, inner: string, outer: string) {
  return makeSprite(size, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

function dotSprite(size: number, color: string) {
  return makeSprite(size, (g, s) => {
    g.fillStyle = `rgb(${color})`;
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    g.fill();
  });
}

export default function Particles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // ── sprites ──────────────────────────────────────────────────────────────
    const starDots  = STAR_COLORS.map((c) => dotSprite(16, c));
    const starGlows = STAR_COLORS.map((c) => radialSprite(64, `rgba(${c},0.4)`, `rgba(${c},0)`));
    const orbGlows  = ORB_COLORS.map((c) => radialSprite(256, `rgba(${c},1)`, `rgba(${c},0)`));
    const headGlow  = radialSprite(32, "rgba(255,255,255,1)", "rgba(180,230,255,0)");

    // ── collections ──────────────────────────────────────────────────────────
    const stars:  Star[]  = [];
    const orbs:   Orb[]   = [];
    const shoots: Shoot[] = [];

    // CSS-pixel size of the canvas; drawing happens in CSS pixels
    let w = 0;
    let h = 0;

    // ── draw ─────────────────────────────────────────────────────────────────
    const draw = () => {
      ctx.clearRect(0, 0, w, h);

      // ── orbs ──
      for (const o of orbs) {
        ctx.globalAlpha = o.opacity;
        ctx.drawImage(orbGlows[o.color], o.x - o.radius, o.y - o.radius, o.radius * 2, o.radius * 2);
      }

      // ── stars ──
      for (const p of stars) {
        const opacity = 0.5 - 0.5 * Math.cos(p.phase);
        if (opacity < 0.004) continue;
        ctx.globalAlpha = opacity;
        ctx.drawImage(starDots[p.color], p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
        // tiny glow for bigger stars
        if (p.size > 1.2) {
          const g = p.size * 4;
          ctx.drawImage(starGlows[p.color], p.x - g, p.y - g, g * 2, g * 2);
        }
      }

      // ── shooting stars ──
      for (const s of shoots) {
        const alpha = 1 - s.life / s.maxLife;
        const tailX = s.x - Math.cos(s.angle) * s.len;
        const tailY = s.y - Math.sin(s.angle) * s.len;

        const g = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
        g.addColorStop(0, "rgba(180,230,255,0)");
        g.addColorStop(0.6, `rgba(200,240,255,${(alpha * 0.5).toFixed(3)})`);
        g.addColorStop(1, `rgba(255,255,255,${alpha.toFixed(3)})`);

        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(s.x, s.y);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // head glow
        ctx.globalAlpha = alpha;
        ctx.drawImage(headGlow, s.x - 6, s.y - 6, 12, 12);
      }

      ctx.globalAlpha = 1;
    };

    // ── size: HiDPI backing store + proportional repositioning ──────────────
    const resize = () => {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      if (w && h && (cw !== w || ch !== h)) {
        const sx = cw / w;
        const sy = ch / h;
        for (const p of stars)  { p.x *= sx; p.y *= sy; }
        for (const o of orbs)   { o.x *= sx; o.y *= sy; }
        for (const s of shoots) { s.x *= sx; s.y *= sy; }
      }
      w = cw;
      h = ch;

      const bw = Math.round(cw * dpr);
      const bh = Math.round(ch * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!running) draw(); // keep the still frame correct when paused
    };

    // ── spawn helpers ────────────────────────────────────────────────────────
    const spawnStar = (): Star => ({
      x: Math.random() * w,
      y: Math.random() * h,
      size: randBetween(0.3, 1.8),
      speedX: (Math.random() - 0.5) * 0.12,
      speedY: (Math.random() - 0.5) * 0.12,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: (Math.PI * 2) / randBetween(290, 1000), // full cycle: ~5–17 s
      color: Math.floor(Math.random() * STAR_COLORS.length),
    });

    const spawnOrb = (): Orb => ({
      x: Math.random() * w,
      y: Math.random() * h,
      radius: randBetween(60, 180),
      speedX: (Math.random() - 0.5) * 0.08,
      speedY: (Math.random() - 0.5) * 0.06,
      opacity: randBetween(0.04, 0.13),
      opacityDir: Math.random() > 0.5 ? 1 : -1,
      color: Math.floor(Math.random() * ORB_COLORS.length),
    });

    const spawnShoot = (): Shoot => ({
      x: Math.random() * w,
      y: Math.random() * (h * 0.5),
      len: randBetween(80, 200),
      speed: randBetween(8, 16),
      angle: randBetween(Math.PI * 0.1, Math.PI * 0.35),
      life: 0,
      maxLife: randBetween(30, 60),
    });

    // ── update (f = elapsed time in 60 fps frames, so speed is refresh-rate independent) ──
    let clock = 0;
    let nextShoot = randBetween(20, 80); // frames until next shooting star

    const update = (f: number) => {
      clock += f;

      // ── orbs ──
      for (const o of orbs) {
        o.x += o.speedX * f;
        o.y += o.speedY * f;
        o.opacity += o.opacityDir * 0.0003 * f;
        if (o.opacity > 0.14) { o.opacity = 0.14; o.opacityDir = -1; }
        if (o.opacity < 0.03) { o.opacity = 0.03; o.opacityDir =  1; }
        if (o.x < -o.radius) o.x = w + o.radius;
        if (o.x > w + o.radius) o.x = -o.radius;
        if (o.y < -o.radius) o.y = h + o.radius;
        if (o.y > h + o.radius) o.y = -o.radius;
      }

      // ── stars ──
      for (const p of stars) {
        p.x += p.speedX * f;
        p.y += p.speedY * f;
        p.phase += p.twinkleSpeed * f;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;
      }

      // ── shooting stars ──
      if (clock >= nextShoot) {
        // spawn 1-3 at once occasionally
        const batch = Math.random() < 0.25 ? Math.floor(randBetween(2, 4)) : 1;
        for (let b = 0; b < batch; b++) shoots.push(spawnShoot());
        nextShoot = clock + randBetween(40, 140);
      }

      for (let i = shoots.length - 1; i >= 0; i--) {
        const s = shoots[i];
        s.x += Math.cos(s.angle) * s.speed * f;
        s.y += Math.sin(s.angle) * s.speed * f;
        s.life += f;
        if (s.life >= s.maxLife) shoots.splice(i, 1);
      }
    };

    // ── loop control ─────────────────────────────────────────────────────────
    let running = false;
    let animId = 0;
    let last = 0;

    const tick = (now: number) => {
      update(Math.min((now - last) / FRAME_MS, MAX_STEP));
      last = now;
      draw();
      animId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      animId = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(animId);
    };

    // ── initial population ───────────────────────────────────────────────────
    resize();
    for (let i = 0; i < STAR_COUNT; i++) stars.push(spawnStar());
    for (let i = 0; i < ORB_COUNT;  i++) orbs.push(spawnOrb());

    // ── run only when visible and motion is allowed ──────────────────────────
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = true;

    const sync = () => {
      if (inView && !motionQuery.matches) {
        start();
      } else {
        stop();
        if (motionQuery.matches) {
          shoots.length = 0;
          draw(); // single still frame
        }
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    io.observe(canvas);

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener("resize", resize); // catches devicePixelRatio changes (zoom, monitor switch)
    motionQuery.addEventListener("change", sync);
    sync();

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", sync);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}
