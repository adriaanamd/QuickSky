import { useEffect, useRef } from 'react';

export type WeatherAtmosphere =
  | 'sunny'
  | 'clear-night'
  | 'cloudy'
  | 'rainy'
  | 'stormy'
  | 'snow'
  | 'fog';

interface WeatherParticlesProps {
  atmosphere: WeatherAtmosphere;
  windSpeed?: number;
  intensity?: 'light' | 'moderate' | 'heavy';
}

interface RainDrop {
  x: number;
  y: number;
  z: number; // 0 (far) -> 1 (close): close drops are bigger & fall faster
  len: number;
  width: number;
  vy: number;
  vx: number;
  alpha: number;
}

interface Splash {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
}

interface CloudBlob {
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  alpha: number;
  layer: number;
}

export function WeatherParticles({
  atmosphere,
  windSpeed = 4,
  intensity = 'moderate',
}: WeatherParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const isRain = atmosphere === 'rainy' || atmosphere === 'stormy';
    const isStorm = atmosphere === 'stormy';

    // Wind slant in px/s (stronger for storms/typhoons and higher wind speeds)
    const windTilt = isStorm
      ? -(130 + Math.min(windSpeed * 12, 220))
      : atmosphere === 'rainy'
        ? -(35 + Math.min(windSpeed * 6, 110))
        : 0;

    // Initialize raindrops with depth parallax: close drops (z near 1) are bigger & faster
    const dropCount = isRain
      ? Math.min(
          isStorm ? 230 : intensity === 'light' ? 75 : 135,
          Math.max(60, Math.floor((width * height) / (isStorm ? 5500 : 8800)))
        )
      : 0;

    const createDrop = (spawnAtTop: boolean): RainDrop => {
      // Skew slightly toward mid-far drops while keeping distinct foreground drops
      const z = Math.pow(Math.random(), 1.2) * 0.92 + 0.08;
      const baseSpeed = isStorm ? 780 : intensity === 'light' ? 460 : 590;
      const baseLen = isStorm ? 24 : intensity === 'light' ? 14 : 18;
      const speedScale = 0.42 + z * 1.48; // close drops fall ~3.5x faster than far drops
      const sizeScale = 0.38 + z * 1.55;  // close drops are noticeably longer & thicker

      const vy = baseSpeed * speedScale * (0.9 + Math.random() * 0.2);
      const vx = windTilt * speedScale * (0.85 + Math.random() * 0.3);

      return {
        x: Math.random() * (width + Math.abs(windTilt) * 1.2) - Math.max(0, -windTilt * 0.4),
        y: spawnAtTop ? -Math.random() * 140 - 20 : Math.random() * height,
        z,
        len: baseLen * sizeScale,
        width: 0.55 + z * (isStorm ? 2.15 : 1.75),
        vy,
        vx,
        alpha: 0.11 + z * (isStorm ? 0.54 : 0.44),
      };
    };

    const drops: RainDrop[] = Array.from({ length: dropCount }, () => createDrop(false));
    const splashes: Splash[] = [];

    // Ambient particles for sunny motes, snow, or clear-night stars
    const ambientCount =
      atmosphere === 'snow'
        ? Math.min(110, Math.floor((width * height) / 12000))
        : atmosphere === 'clear-night'
          ? 70
          : atmosphere === 'sunny'
            ? 34
            : 0;

    const ambient: AmbientParticle[] = Array.from({ length: ambientCount }, () => {
      const z = Math.random();
      if (atmosphere === 'snow') {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          r: 1.0 + z * 2.8,
          vx: (Math.random() - 0.5) * 18 - windSpeed * 1.5,
          vy: (28 + z * 65),
          phase: Math.random() * Math.PI * 2,
          alpha: 0.25 + z * 0.55,
        };
      }
      if (atmosphere === 'clear-night') {
        return {
          x: Math.random() * width,
          y: Math.random() * height * 0.62,
          z,
          r: 0.6 + z * 1.2,
          vx: 0,
          vy: 0,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.2 + Math.random() * 0.5,
        };
      }
      // Sunny golden motes
      return {
        x: Math.random() * width,
        y: Math.random() * height * 0.78,
        z,
        r: 1.0 + z * 2.0,
        vx: -6 - z * 10,
        vy: -5 - z * 8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.08 + z * 0.18,
      };
    });

    // Cloud formations for cloudy / fog / stormy skies
    const cloudCount =
      atmosphere === 'cloudy' || atmosphere === 'fog'
        ? 10
        : isStorm
          ? 6
          : 0;

    const clouds: CloudBlob[] = Array.from({ length: cloudCount }, (_, i) => {
      const layer = i % 3;
      const isFog = atmosphere === 'fog';
      return {
        x: Math.random() * (width + 400) - 200,
        y: isFog
          ? height * (0.2 + (i / cloudCount) * 0.7)
          : height * (0.04 + (layer * 0.14) + Math.random() * 0.08),
        rx: (isFog ? 340 : 220) + Math.random() * 260,
        ry: (isFog ? 70 : 65) + Math.random() * 65,
        vx: (6 + layer * 5 + Math.random() * 5) * (isStorm ? 2.2 : 1),
        alpha: isStorm ? 0.085 : isFog ? 0.085 : 0.085 + layer * 0.028,
        layer,
      };
    });

    // Lightning state for thunderstorms/typhoons
    let lightningAlpha = 0;
    let lightningX = width * 0.5;
    let nextLightningIn = 2.8 + Math.random() * 5.0;

    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Sunny warm solar corona & soft rays
      if (atmosphere === 'sunny') {
        const sunX = width * 0.84;
        const sunY = height * 0.12;
        const corona = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.max(width, height) * 0.55);
        corona.addColorStop(0, 'rgba(255, 206, 118, 0.20)');
        corona.addColorStop(0.22, 'rgba(240, 160, 62, 0.10)');
        corona.addColorStop(0.55, 'rgba(215, 120, 35, 0.03)');
        corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = corona;
        ctx.fillRect(0, 0, width, height);

        // Subtle warm floating motes
        for (const p of ambient) {
          p.phase += dt * 1.1;
          p.x += p.vx * dt;
          p.y += (p.vy + Math.sin(p.phase) * 4) * dt;
          if (p.x < -10) p.x = width + 10;
          if (p.y < -10) p.y = height * 0.8;

          const glowAlpha = p.alpha * (0.65 + 0.35 * Math.sin(p.phase * 1.4));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 214, 140, ${glowAlpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 2. Clear night twinkling stars
      if (atmosphere === 'clear-night') {
        for (const p of ambient) {
          p.phase += dt * (0.8 + p.z * 0.9);
          const twinkle = p.alpha * (0.55 + 0.45 * Math.sin(p.phase));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(218, 228, 250, ${twinkle.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 3. Drifting cloud / fog / storm cloud layers
      if (clouds.length > 0) {
        for (const c of clouds) {
          c.x += c.vx * dt;
          if (c.x - c.rx > width + 80) {
            c.x = -c.rx - 80;
          }

          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.scale(1, c.ry / c.rx);
          const grad = ctx.createRadialGradient(0, 0, c.rx * 0.1, 0, 0, c.rx);
          const tint = isStorm ? '130, 145, 180' : '195, 208, 226';
          grad.addColorStop(0, `rgba(${tint}, ${c.alpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(${tint}, ${(c.alpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${tint}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, c.rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 4. Thunderstorm / typhoon atmospheric lightning glow
      if (isStorm && !prefersReducedMotion) {
        nextLightningIn -= dt;
        if (nextLightningIn <= 0) {
          lightningAlpha = 0.22 + Math.random() * 0.14;
          lightningX = width * (0.2 + Math.random() * 0.6);
          nextLightningIn = 4.2 + Math.random() * 6.5;
        }
        if (lightningAlpha > 0.005) {
          const flash = ctx.createRadialGradient(
            lightningX,
            height * 0.12,
            10,
            lightningX,
            height * 0.18,
            Math.max(width, height) * 0.65
          );
          flash.addColorStop(0, `rgba(205, 220, 255, ${lightningAlpha.toFixed(3)})`);
          flash.addColorStop(0.45, `rgba(155, 175, 235, ${(lightningAlpha * 0.35).toFixed(3)})`);
          flash.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = flash;
          ctx.fillRect(0, 0, width, height);
          lightningAlpha *= Math.pow(0.015, dt);
        }
      }

      // 5. Snow particles
      if (atmosphere === 'snow') {
        for (const p of ambient) {
          p.phase += dt * 1.4;
          p.x += (p.vx + Math.sin(p.phase) * 16) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(226, 234, 245, ${p.alpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 6. Rain particle system (close drops are bigger and fall faster)
      if (isRain) {
        ctx.lineCap = 'round';
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (!prefersReducedMotion) {
            d.x += d.vx * dt;
            d.y += d.vy * dt;
          }

          const norm = Math.hypot(d.vx, d.vy) || 1;
          const dx = (d.vx / norm) * d.len;
          const dy = (d.vy / norm) * d.len;

          const grad = ctx.createLinearGradient(d.x - dx, d.y - dy, d.x, d.y);
          grad.addColorStop(0, 'rgba(180, 208, 242, 0)');
          grad.addColorStop(1, `rgba(200, 222, 248, ${d.alpha.toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(d.x - dx, d.y - dy);
          ctx.lineTo(d.x, d.y);
          ctx.stroke();

          // Respawn when passing bottom or left/right edges
          if (d.y - d.len > height) {
            if (d.z > 0.72 && splashes.length < 28 && Math.random() < 0.45) {
              splashes.push({
                x: d.x,
                y: height - 2 - Math.random() * 8,
                r: 1,
                maxR: 5 + d.z * 7,
                alpha: d.alpha * 0.55,
              });
            }
            drops[i] = createDrop(true);
          } else if (d.x < -120 || d.x > width + 120) {
            d.x = d.x < -120 ? width + 40 : -40;
          }
        }

        // Subtle foreground drop splashes near bottom
        for (let i = splashes.length - 1; i >= 0; i--) {
          const s = splashes[i];
          s.r += dt * 36;
          s.alpha -= dt * 1.4;
          if (s.alpha <= 0 || s.r >= s.maxR) {
            splashes.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, s.r, s.r * 0.35, 0, Math.PI, Math.PI * 2);
          ctx.strokeStyle = `rgba(198, 220, 248, ${s.alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [atmosphere, windSpeed, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[5]"
    />
  );
}
