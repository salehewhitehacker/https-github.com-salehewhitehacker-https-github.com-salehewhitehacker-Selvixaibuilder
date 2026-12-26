import React, { useEffect, useRef } from 'react';

type ParticleKind = 'snow_dot' | 'snow_crystal' | 'star' | 'ice_crystal';

interface WinterParticle {
  kind: ParticleKind;
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  twinkleSpeed: number;
  color: string;
  depth: number;
}

interface ChristmasSnowCanvasProps {
  /** 'full' for hero/dashboard, 'subtle' for footer or compact areas */
  intensity?: 'full' | 'subtle';
  className?: string;
}

const STAR_COLORS = ['#F59E0B', '#FCD34D', '#258BFF', '#60A5FA', '#FFFFFF'];

function pickKind(rand: number): ParticleKind {
  if (rand < 0.50) return 'snow_dot';
  if (rand < 0.74) return 'snow_crystal';
  if (rand < 0.90) return 'star';
  return 'ice_crystal';
}

function createParticle(width: number, height: number, spawnAbove: boolean): WinterParticle {
  const kind = pickKind(Math.random());
  const depth = 0.38 + Math.random() * 0.62; // 0.38 far -> 1.0 near
  const baseSize =
    kind === 'snow_dot'
      ? 1.5 + depth * 3.2
      : kind === 'snow_crystal'
      ? 4.6 + depth * 6.0
      : kind === 'star'
      ? 2.2 + depth * 3.8
      : 5.2 + depth * 6.5;

  const speedY =
    kind === 'snow_dot'
      ? 0.35 + depth * 1.05
      : kind === 'snow_crystal'
      ? 0.28 + depth * 0.75
      : kind === 'star'
      ? 0.18 + depth * 0.48
      : 0.22 + depth * 0.58;

  const color =
    kind === 'star'
      ? STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
      : kind === 'ice_crystal'
      ? Math.random() > 0.45
        ? '#38BDF8'
        : '#60A5FA'
      : '#FFFFFF';

  return {
    kind,
    x: Math.random() * width,
    y: spawnAbove ? -baseSize * 2 - Math.random() * 40 : Math.random() * height,
    size: baseSize,
    speedY,
    driftAmp: 12 + Math.random() * 26 * depth,
    driftSpeed: 0.35 + Math.random() * 0.65,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.018,
    opacity:
      kind === 'star'
        ? 0.55 + Math.random() * 0.42
        : kind === 'ice_crystal'
        ? 0.32 + depth * 0.36
        : 0.48 + depth * 0.48,
    twinkleSpeed: 1.4 + Math.random() * 2.2,
    color,
    depth,
  };
}

function drawSnowflakeCrystal(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = Math.cos(a) * r;
    const y2 = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);

    const b1 = r * 0.62;
    const bx = Math.cos(a) * b1;
    const by = Math.sin(a) * b1;
    const branchLen = r * 0.3;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.55) * branchLen, by + Math.sin(a + 0.55) * branchLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.55) * branchLen, by + Math.sin(a - 0.55) * branchLen);
  }
  ctx.stroke();
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawIceCrystal(ctx: CanvasRenderingContext2D, r: number) {
  // Outer translucent hexagon with inner prism lines
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(-Math.cos(a) * r, -Math.sin(a) * r);
  }
  ctx.stroke();
}

/**
 * Lightweight GPU-friendly 60fps falling snow, glowing stars, and ice crystals overlay.
 * Always pointer-events: none, respects prefers-reduced-motion, reduces density on mobile,
 * pauses when tab is hidden, and cleans up all loops/listeners on unmount.
 */
export const ChristmasSnowCanvas: React.FC<ChristmasSnowCanvasProps> = ({
  intensity = 'full',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motionQuery?.matches) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: WinterParticle[] = [];
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const computeCount = (w: number, h: number) => {
      const isMobile = w <= 640;
      const areaFactor = (w * h) / 24000;
      const raw = intensity === 'subtle' ? Math.round(areaFactor * 0.65) : Math.round(areaFactor);
      if (intensity === 'subtle') {
        return Math.max(12, Math.min(isMobile ? 18 : 34, raw));
      }
      return Math.max(28, Math.min(isMobile ? 42 : 92, raw));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = computeCount(width, height);
      if (particles.length === 0) {
        particles = Array.from({ length: targetCount }, () => createParticle(width, height, false));
      } else if (particles.length < targetCount) {
        const extra = targetCount - particles.length;
        for (let i = 0; i < extra; i++) {
          particles.push(createParticle(width, height, false));
        }
      } else if (particles.length > targetCount) {
        particles.length = targetCount;
      }
    };

    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', resize, { passive: true });

    const renderFrame = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      const frameScale = dt * 60;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY * frameScale;
        p.rotation += p.rotationSpeed * frameScale;
        const swayX = Math.sin(elapsed * p.driftSpeed + p.phase) * p.driftAmp;
        const drawX = p.x + swayX;

        // Fade smoothly near the bottom edge before recycling at the top
        const bottomFade = p.y > height - 48 ? Math.max(0, (height - p.y) / 48) : 1;
        const twinkle =
          p.kind === 'star' || p.kind === 'ice_crystal'
            ? 0.65 + 0.35 * Math.sin(elapsed * p.twinkleSpeed + p.phase * 1.7)
            : 1;
        const alpha = p.opacity * bottomFade * twinkle;

        if (alpha > 0.01) {
          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.globalAlpha = alpha;

          if (p.kind === 'snow_dot') {
            ctx.fillStyle = p.color;
            ctx.shadowColor = 'rgba(20, 85, 217, 0.28)';
            ctx.shadowBlur = p.size * 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fill();
            if (p.depth > 0.72) {
              ctx.globalAlpha = alpha * 0.28;
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 2.0, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (p.kind === 'snow_crystal') {
            ctx.rotate(p.rotation);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.shadowColor = 'rgba(37, 139, 255, 0.42)';
            ctx.shadowBlur = 4;
            ctx.lineWidth = Math.max(0.95, p.size * 0.14);
            ctx.lineCap = 'round';
            drawSnowflakeCrystal(ctx, p.size);
          } else if (p.kind === 'star') {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = p.size * 2.4;
            drawFourPointStar(ctx, p.size * 1.4);
          } else {
            ctx.rotate(p.rotation);
            ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1;
            ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
            ctx.shadowBlur = 6;
            drawIceCrystal(ctx, p.size * 0.88);
          }

          ctx.restore();
        }

        if (p.y > height + p.size * 3) {
          particles[i] = createParticle(width, height, true);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (disposed || rafId !== null || document.hidden) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    startLoop();

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
};
