import { memo } from "react";
import { createSeededRandom } from "./stageMath";
import StageWords from "./StageWords";
import type { StageThemeProps } from "./types";
import { useStageCanvas } from "./useStageCanvas";

interface MachiWindow {
  u: number;
  v: number;
  w: number;
  h: number;
  lit: boolean;
  cool: boolean;
  phase: number;
}

interface MachiSign {
  u: number;
  v: number;
  w: number;
  h: number;
  color: string;
}

interface MachiBuilding {
  x: number;
  w: number;
  h: number;
  antenna: number;
  windows: MachiWindow[];
  sign?: MachiSign;
}

interface LayerOptions {
  minW: number;
  maxW: number;
  minH: number;
  maxH: number;
  windowGapU: number;
  windowGapV: number;
  darkChance: number;
  litChance: number;
  signChance: number;
}

const SIGN_COLORS = ["#5ad7ff", "#ff6f9c", "#ffc857", "#9d8cff"];

/** 程序化生成一层街景：楼宽、楼高、窗格与霓虹招牌都由固定种子决定 */
function createLayer(seed: number, count: number, options: LayerOptions): MachiBuilding[] {
  const rnd = createSeededRandom(seed);
  const buildings: MachiBuilding[] = [];
  let cursor = -0.04;

  for (let index = 0; index < count; index += 1) {
    const w = options.minW + rnd() * (options.maxW - options.minW);
    const h = options.minH + rnd() * (options.maxH - options.minH);
    const cols = Math.max(2, Math.floor(w / options.windowGapU));
    const rows = Math.max(2, Math.floor(h / options.windowGapV));
    const windows: MachiWindow[] = [];

    for (let col = 0; col < cols; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        if (rnd() < options.darkChance) continue;
        windows.push({
          u: (col + 0.26) / cols,
          v: (row + 0.24) / rows,
          w: 0.48 / cols,
          h: 0.44 / rows,
          lit: rnd() < options.litChance,
          cool: rnd() < 0.14,
          phase: rnd() * Math.PI * 2,
        });
      }
    }

    const sign: MachiSign | undefined =
      rnd() < options.signChance
        ? {
            u: 0.1 + rnd() * 0.55,
            v: 0.08 + rnd() * 0.28,
            w: 0.1 + rnd() * 0.08,
            h: 0.16 + rnd() * 0.16,
            color: SIGN_COLORS[Math.floor(rnd() * SIGN_COLORS.length)],
          }
        : undefined;

    buildings.push({
      x: cursor,
      w,
      h,
      antenna: rnd() < 0.32 ? 0.06 + rnd() * 0.12 : 0,
      windows,
      sign,
    });
    cursor += w + 0.004 + rnd() * 0.012;
  }

  return buildings;
}

const FAR_BUILDINGS = createLayer(31, 24, {
  minW: 0.04,
  maxW: 0.075,
  minH: 0.14,
  maxH: 0.27,
  windowGapU: 0.036,
  windowGapV: 0.062,
  darkChance: 0.58,
  litChance: 0.32,
  signChance: 0,
});

const MID_BUILDINGS = createLayer(57, 15, {
  minW: 0.06,
  maxW: 0.11,
  minH: 0.2,
  maxH: 0.4,
  windowGapU: 0.032,
  windowGapV: 0.05,
  darkChance: 0.34,
  litChance: 0.62,
  signChance: 0.28,
});

const NEAR_BUILDINGS = createLayer(93, 11, {
  minW: 0.085,
  maxW: 0.15,
  minH: 0.26,
  maxH: 0.45,
  windowGapU: 0.042,
  windowGapV: 0.058,
  darkChance: 0.26,
  litChance: 0.68,
  signChance: 0.45,
});

const STAR_RANDOM = createSeededRandom(404);
const NIGHT_STARS = Array.from({ length: 78 }, () => ({
  x: STAR_RANDOM(),
  y: STAR_RANDOM() * 0.56,
  phase: STAR_RANDOM() * Math.PI * 2,
  speed: 0.4 + STAR_RANDOM() * 1.4,
  alpha: 0.35 + STAR_RANDOM() * 0.6,
}));

const MACHI_COLORS: Record<"far" | "mid" | "near", string> = {
  far: "#2a224e",
  mid: "#191635",
  near: "#0b0b1d",
};

/** 町景：暮色中的微缩街景，窗灯、霓虹、路灯与缓慢驶过的电车 */
function MachiTheme({ activeLine, getTime }: StageThemeProps) {
  const canvasRef = useStageCanvas(({ ctx, width, height, elapsed }) => {
    const baseY = Math.round(height * 0.9);

    // 暮色天空
    const sky = ctx.createLinearGradient(0, 0, 0, baseY);
    sky.addColorStop(0, "#0e1132");
    sky.addColorStop(0.42, "#32275a");
    sky.addColorStop(0.7, "#7c4261");
    sky.addColorStop(0.88, "#d47c55");
    sky.addColorStop(1, "#f2ad6b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, baseY);

    // 星星
    for (const star of NIGHT_STARS) {
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * star.speed + star.phase);
      ctx.globalAlpha = star.alpha * twinkle;
      ctx.fillStyle = "#fff3d6";
      ctx.fillRect(Math.round(star.x * width), Math.round(star.y * height), 1.5, 1.5);
    }
    ctx.globalAlpha = 1;

    // 月亮与月晕
    const moonX = width * 0.77;
    const moonY = height * 0.18;
    const moonRadius = Math.max(18, height * 0.042);
    const moonGlow = ctx.createRadialGradient(
      moonX,
      moonY,
      moonRadius * 0.4,
      moonX,
      moonY,
      moonRadius * 4,
    );
    moonGlow.addColorStop(0, "rgba(255, 236, 190, 0.42)");
    moonGlow.addColorStop(1, "rgba(255, 236, 190, 0)");
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffedc2";
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2);
    ctx.fill();

    // 街道底面
    ctx.fillStyle = "#080814";
    ctx.fillRect(0, baseY, width, height - baseY);
    ctx.fillStyle = "rgba(255, 196, 120, 0.35)";
    for (let x = width * 0.04; x < width; x += 64) {
      ctx.fillRect(x, baseY + (height - baseY) * 0.5, 26, 2);
    }

    const drawLayer = (
      buildings: MachiBuilding[],
      color: string,
      layerAlpha: number,
      litAlpha: number,
    ) => {
      for (const building of buildings) {
        const bx = Math.round(building.x * width);
        const bw = Math.round(building.w * width);
        const bh = Math.round(building.h * height);
        const top = baseY - bh;

        ctx.globalAlpha = layerAlpha;
        ctx.fillStyle = color;
        ctx.fillRect(bx, top, bw + 1, bh);
        if (building.antenna) {
          const antennaH = building.antenna * height;
          ctx.fillRect(bx + bw * 0.5, top - antennaH, Math.max(1.5, bw * 0.03), antennaH);
        }

        for (const win of building.windows) {
          if (win.lit) {
            const pulse =
              0.78 + 0.22 * Math.sin(elapsed * (0.6 + (win.phase % 1.4)) + win.phase);
            ctx.globalAlpha = layerAlpha * litAlpha * pulse;
            ctx.fillStyle = win.cool ? "#a6e4ff" : "#ffcf88";
          } else {
            ctx.globalAlpha = layerAlpha * 0.3;
            ctx.fillStyle = "#34325c";
          }
          ctx.fillRect(
            bx + win.u * bw,
            top + win.v * bh,
            Math.max(1.5, win.w * bw),
            Math.max(1.5, win.h * bh),
          );
        }

        if (building.sign) {
          const sign = building.sign;
          const sx = bx + sign.u * bw;
          const sy = top + sign.v * bh;
          const sw = sign.w * bw;
          const sh = sign.h * bh;
          const glow = 0.55 + 0.45 * Math.sin(elapsed * 1.6 + sign.u * 12);
          ctx.globalAlpha = layerAlpha * 0.2 * glow;
          ctx.fillStyle = sign.color;
          ctx.fillRect(sx - sw * 0.8, sy - sh * 0.5, sw * 2.6, sh * 2);
          ctx.globalAlpha = layerAlpha * 0.92;
          ctx.fillRect(sx, sy, sw, sh);
          ctx.globalAlpha = layerAlpha * 0.5;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(sx + sw * 0.18, sy + sh * 0.18, sw * 0.64, Math.max(1, sh * 0.12));
          ctx.fillRect(sx + sw * 0.18, sy + sh * 0.42, sw * 0.64, Math.max(1, sh * 0.12));
        }
      }
      ctx.globalAlpha = 1;
    };

    drawLayer(FAR_BUILDINGS, MACHI_COLORS.far, 0.9, 0.75);
    drawLayer(MID_BUILDINGS, MACHI_COLORS.mid, 0.96, 0.95);

    // 横穿画面的电车与轨道
    const trackY = Math.round(baseY - height * 0.055);
    ctx.fillStyle = "#0a0a1a";
    ctx.fillRect(0, trackY, width, 2);
    const tramWidth = Math.min(width * 0.2, 220);
    const tramHeight = Math.max(22, height * 0.034);
    const tramX = ((elapsed * 0.05) % 1.55 - 0.32) * width;
    const tramY = trackY - tramHeight;
    ctx.fillStyle = "#15152c";
    ctx.fillRect(tramX, tramY, tramWidth, tramHeight);
    ctx.fillStyle = "#25254a";
    ctx.fillRect(tramX + tramWidth * 0.06, tramY - 4, tramWidth * 0.88, 4);
    // 电车车窗
    const windowCount = 6;
    for (let index = 0; index < windowCount; index += 1) {
      const wx = tramX + tramWidth * (0.07 + index * 0.15);
      ctx.fillStyle = index % 3 === 1 ? "#bfe6ff" : "#ffd58f";
      ctx.fillRect(wx, tramY + tramHeight * 0.28, tramWidth * 0.1, tramHeight * 0.42);
    }
    // 车头灯与光晕
    const headX = tramX + tramWidth - 4;
    const headGlow = ctx.createRadialGradient(
      headX,
      tramY + tramHeight * 0.55,
      0,
      headX,
      tramY + tramHeight * 0.55,
      tramHeight * 2.2,
    );
    headGlow.addColorStop(0, "rgba(255, 224, 150, 0.8)");
    headGlow.addColorStop(1, "rgba(255, 224, 150, 0)");
    ctx.fillStyle = headGlow;
    ctx.beginPath();
    ctx.arc(headX, tramY + tramHeight * 0.55, tramHeight * 2.2, 0, Math.PI * 2);
    ctx.fill();

    drawLayer(NEAR_BUILDINGS, MACHI_COLORS.near, 1, 1);

    // 街边路灯
    const drawLamp = (xRatio: number) => {
      const lampX = width * xRatio;
      const lampTop = baseY - height * 0.26;
      const glow = ctx.createRadialGradient(
        lampX,
        lampTop,
        0,
        lampX,
        lampTop,
        height * 0.16,
      );
      glow.addColorStop(0, "rgba(255, 208, 130, 0.5)");
      glow.addColorStop(1, "rgba(255, 208, 130, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lampX, lampTop, height * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b0b1c";
      ctx.fillRect(lampX - 1.5, lampTop, 3, baseY - lampTop);
      ctx.fillRect(lampX - 1.5, lampTop - 3, 22, 4);
      ctx.fillStyle = "#ffe3a8";
      ctx.fillRect(lampX + 15, lampTop - 1, 8, 5);
    };
    drawLamp(0.09);
    drawLamp(0.9);

    // 底部暗角，让歌词更清晰
    const shade = ctx.createLinearGradient(0, baseY - height * 0.3, 0, height);
    shade.addColorStop(0, "rgba(6, 7, 18, 0)");
    shade.addColorStop(1, "rgba(6, 7, 18, 0.72)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, baseY - height * 0.3, width, height - baseY + height * 0.3);
  });

  return (
    <div className="stage-theme machi-theme">
      <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />
      <div className="machi-vignette" aria-hidden="true" />
      <div className="machi-lyrics">
        {activeLine ? (
          <div className="machi-line" key={activeLine.index}>
            <StageWords line={activeLine} getTime={getTime} className="machi-words" />
          </div>
        ) : (
          <p className="stage-theme-idle is-warm">♪ 末班电车还没来…</p>
        )}
      </div>
    </div>
  );
}

export default memo(MachiTheme);
