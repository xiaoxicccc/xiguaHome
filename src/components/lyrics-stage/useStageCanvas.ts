import { useEffect, useRef, type RefObject } from "react";

export interface StageCanvasFrame {
  ctx: CanvasRenderingContext2D;
  /** CSS 像素宽高（已按 DPR 缩放画布） */
  width: number;
  height: number;
  /** 真实经过的秒数，用于环境动画（粒子、场景移动） */
  elapsed: number;
  /** 距上一帧的秒数 */
  delta: number;
}

type DrawFrame = (frame: StageCanvasFrame) => void;

/**
 * 通用 Canvas 舞台：统一处理 DPR 上限、尺寸监听与逐帧绘制。
 * 绘制函数放在 ref 里更新，回调闭包变化不会重启动画循环。
 */
export function useStageCanvas(
  draw: DrawFrame,
  maxDpr = 1.5,
): RefObject<HTMLCanvasElement | null> {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      drawRef.current({ ctx, width, height, elapsed: now / 1000, delta });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [maxDpr]);

  return canvasRef;
}
