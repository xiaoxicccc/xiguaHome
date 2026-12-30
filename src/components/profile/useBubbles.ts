import { useEffect, useRef, type RefObject } from "react";

type Bubble = {
  x: number;
  y: number;
  born: number;
  radius: number;
  drift: number;
  speed: number;
  phase: number;
  life: number;
};

function paint(ctx: CanvasRenderingContext2D, bubble: Bubble, time: number) {
  const age = (time - bubble.born) / 1000;
  if (age < 0) return;
  const { x, y, drift, speed, phase, life } = bubble;
  const r = bubble.radius * Math.min(1, age * 6);
  if (r < 1) return;
  ctx.save();
  ctx.translate(
    x + drift * (1 - Math.exp(-age * 2)) + 18 * Math.sin(phase + age * 3),
    y - speed * age + 14 * Math.sin(age * 4 + phase),
  );
  ctx.globalAlpha = Math.min(1, Math.max(0, (life - age) * 3));
  if (life - age < 0.18) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      ctx.rotate((2 * Math.PI) / 7);
      ctx.beginPath();
      ctx.moveTo(0, r + 3);
      ctx.lineTo(0, r + 10);
      ctx.stroke();
    }
  } else {
    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    rim.addColorStop(0, "#ffffff05");
    rim.addColorStop(0.68, "#ffffff22");
    rim.addColorStop(0.9, "#ffe4fb77");
    rim.addColorStop(1, "#cafffcba");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(1, r * 0.045);
    ctx.stroke();
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 3.55, 4.35);
    ctx.stroke();
    ctx.strokeStyle = "#fff4ad";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0.65, 1.34);
    ctx.stroke();
  }
  ctx.restore();
}

// 只有点击场景或按钮时才绘制，切换主题或关闭动画即释放画布。
export function useBubbles(ref: RefObject<HTMLCanvasElement | null>, enabled: boolean) {
  const bubbles = useRef<Bubble[]>([]);
  const frame = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      bubbles.current = [];
    },
    [enabled],
  );
  return (x?: number, y?: number) => {
    const canvas = ref.current,
      ctx = canvas?.getContext("2d");
    if (!enabled || !canvas || !ctx) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const now = performance.now();
    for (let i = 0; i < 13; i++) {
      bubbles.current.push({
        x: x ?? width * 0.64,
        y: y ?? height * 0.88,
        born: now + i * 36,
        radius: 9 + Math.random() * 25,
        drift: (Math.random() - 0.5) * Math.min(480, width * 0.88),
        speed: 48 + Math.random() * 74,
        phase: Math.random() * 6,
        life: 1.5 + Math.random() * 1.35,
      });
    }
    bubbles.current = bubbles.current.slice(-60);
    if (frame.current) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    function draw(time: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      bubbles.current = bubbles.current.filter((b) => time - b.born < b.life * 1000);
      bubbles.current.forEach((b) => paint(ctx, b, time));
      frame.current = bubbles.current.length ? requestAnimationFrame(draw) : 0;
    }
    frame.current = requestAnimationFrame(draw);
  };
}
