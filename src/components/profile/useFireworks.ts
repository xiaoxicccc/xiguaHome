import { useEffect, useRef, type RefObject } from "react";

const COLORS = ["#59ffe5", "#ff68b7", "#ffcf73", "#96acff"];
const RISE = 480;

function makeBurst(x: number, y: number, radius: number) {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const stars = Array.from({ length: 86 }, (_, i) => {
    const angle = i * 2.4;
    const speed = radius * (i % 3 ? 0.8 + Math.random() * 0.2 : 0.3 + Math.random() * 0.3);
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.8 + Math.random() * 0.85,
      color: i % 4 ? color : "#fff4dc",
    };
  });
  return { x, y, color, stars, start: performance.now() };
}

type Burst = ReturnType<typeof makeBurst>;

function draw(ctx: CanvasRenderingContext2D, burst: Burst, now: number, height: number) {
  const { x, y, color, stars, start } = burst;
  const age = now - start - RISE;
  if (age < 0) {
    const head = y + (height - y) * (age / RISE) ** 2;
    const trail = ctx.createLinearGradient(x, head, x, head + 85);
    trail.addColorStop(0, "#fff");
    trail.addColorStop(0.1, color);
    trail.addColorStop(1, "transparent");
    ctx.fillStyle = trail;
    ctx.fillRect(x, head, 2, 85);
    return;
  }

  // 按时间计算阻力和下坠，低帧率设备上也能保持相同的轨迹。
  const t = age / 1000;
  const tail = Math.max(0, t - 0.075);
  const distance = 1 - Math.exp(-3.2 * t);
  const previous = 1 - Math.exp(-3.2 * tail);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = "lighter";
  if (t < 0.35) {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 58);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.15, color);
    glow.addColorStop(1, "transparent");
    ctx.globalAlpha = 1 - t / 0.35;
    ctx.fillStyle = glow;
    ctx.fillRect(-58, -58, 116, 116);
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 1.6;
  for (const star of stars) {
    if (t >= star.life) continue;
    const intensity = Math.min(1, (star.life - t) * 1.5);
    const px = distance * star.vx;
    const py = distance * star.vy + 35 * t ** 2;
    ctx.globalAlpha = intensity * 0.74;
    ctx.strokeStyle = star.color;
    ctx.beginPath();
    ctx.moveTo(previous * star.vx, previous * star.vy + 35 * tail ** 2);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.globalAlpha = intensity;
    ctx.fillStyle = "#fff";
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }
  ctx.restore();
}

/** 仅在有烟花时请求动画帧，关闭特效或离开主页即释放。 */
export function useFireworks(ref: RefObject<HTMLCanvasElement | null>, motion: boolean) {
  const bursts = useRef<Burst[]>([]);
  const frame = useRef(0);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      bursts.current = [];
    },
    [motion],
  );

  return (x?: number, y?: number) => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const { clientWidth: width, clientHeight: height } = canvas;
    const radius = Math.min(width * 0.18, height * 0.23, 155);
    bursts.current.push(
      makeBurst(
        x ?? width * (0.44 + Math.random() * 0.2),
        y ?? height * (0.24 + Math.random() * 0.15),
        radius,
      ),
    );
    if (bursts.current.length > 6) bursts.current.shift();
    if (frame.current) return;

    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);

    const paint = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      bursts.current = bursts.current.filter((burst) => now - burst.start < RISE + 1650);
      for (const burst of bursts.current) draw(ctx, burst, now, height);
      frame.current = bursts.current.length ? requestAnimationFrame(paint) : 0;
    };
    frame.current = requestAnimationFrame(paint);
  };
}
