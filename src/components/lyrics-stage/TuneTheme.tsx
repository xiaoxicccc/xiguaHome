import { memo } from "react";
import { createSeededRandom } from "./stageMath";
import StageWords from "./StageWords";
import type { StageThemeProps } from "./types";
import { useStageCanvas } from "./useStageCanvas";

const random = createSeededRandom(20240607);

// 像素夜空里的星星：相对坐标 + 闪烁参数，保证每次进入场景都一致
const STARS = Array.from({ length: 72 }, () => ({
  x: random(),
  y: random() * 0.56,
  phase: random() * Math.PI * 2,
  speed: 0.5 + random() * 1.8,
  warm: random() > 0.72,
  bright: 0.45 + random() * 0.55,
}));

// 远山 / 近山的像素脊线（每列高度比例），按列循环铺满
const FAR_RIDGE = Array.from({ length: 26 }, (_, index) => {
  const wave = Math.sin(index * 0.55) * 0.5 + Math.sin(index * 1.3 + 1) * 0.3;
  return 0.46 + wave * 0.12;
});
const NEAR_RIDGE = Array.from({ length: 22 }, (_, index) => {
  const wave = Math.sin(index * 0.8 + 2) * 0.5 + Math.cos(index * 1.9) * 0.22;
  return 0.62 + wave * 0.1;
});

// 山间小屋的暖灯位置
const LAMPS = [
  { x: 0.16, y: 0.58, phase: 0.4 },
  { x: 0.29, y: 0.55, phase: 2.1 },
  { x: 0.66, y: 0.57, phase: 4.4 },
  { x: 0.88, y: 0.6, phase: 1.2 },
];

// 漂过的像素音符
const NOTES = Array.from({ length: 5 }, (_, index) => ({
  x: random(),
  y: 0.2 + random() * 0.28,
  speed: 0.014 + random() * 0.012,
  phase: random() * Math.PI * 2,
  gap: 0.2 + index * 0.07,
  cyan: index % 2 === 0,
}));

// 像素小伙伴：一只围着青色围巾的小橘猫
const PET_PALETTE: Record<string, string> = {
  c: "#f0a85c",
  e: "#1b1636",
  w: "#ffe7c2",
  k: "#5ad7ff",
};
const PET_SPRITE = [
  "..c.....c..",
  ".ccc...ccc.",
  ".ccccccccc.",
  ".ccecceccc.",
  ".ccccccccc.",
  "..kkkkkkk..",
  ".ccwwwcccc.",
  ".ccwwwwwcc.",
  "..ccwwccc..",
  "..cc...cc..",
];

/** 调谐：像素夜晚场景 + 沿路点亮的像素歌词 + 一只陪你听歌的小猫 */
function TuneTheme({ activeLine, getTime }: StageThemeProps) {
  const canvasRef = useStageCanvas(({ ctx, width, height, elapsed }) => {
    const px = Math.max(4, Math.round(height * 0.009));
    const cols = Math.ceil(width / px) + 1;

    // 夜空渐变
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#0a0f2c");
    sky.addColorStop(0.55, "#1b2852");
    sky.addColorStop(1, "#2b3f6b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // 星星：闪烁的像素方块
    for (const star of STARS) {
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * star.speed + star.phase);
      if (twinkle * star.bright < 0.18) continue;
      ctx.globalAlpha = twinkle * star.bright;
      ctx.fillStyle = star.warm ? "#ffe4a3" : "#bfe3ff";
      const size = star.bright > 0.8 ? px : Math.max(2, Math.round(px * 0.6));
      ctx.fillRect(Math.round(star.x * width), Math.round(star.y * height), size, size);
    }
    ctx.globalAlpha = 1;

    // 像素月亮
    const moonX = Math.round(width * 0.8);
    const moonY = Math.round(height * 0.17);
    const moonRadius = px * 4.5;
    ctx.fillStyle = "#ffe7a6";
    for (let dy = -moonRadius; dy <= moonRadius; dy += px) {
      const span = Math.sqrt(Math.max(0, moonRadius * moonRadius - dy * dy));
      const startX = Math.round((moonX - span) / px) * px;
      const endX = Math.round((moonX + span) / px) * px;
      ctx.fillRect(startX, Math.round(moonY + dy), Math.max(px, endX - startX), px);
    }

    // 远山与近山：按像素列堆出阶梯轮廓
    const drawRidge = (ridge: number[], color: string, horizonRatio: number) => {
      ctx.fillStyle = color;
      for (let col = 0; col < cols; col += 1) {
        const ratio = ridge[col % ridge.length];
        const top = Math.round((ratio * height) / px) * px;
        const bottom = Math.round(horizonRatio * height);
        ctx.fillRect(col * px, top, px + 1, Math.max(0, bottom - top));
      }
    };
    drawRidge(FAR_RIDGE, "#162350", 0.78);
    drawRidge(NEAR_RIDGE, "#0d1736", 0.8);

    // 地平线与湖面
    const horizon = Math.round(height * 0.78);
    ctx.fillStyle = "#070c20";
    ctx.fillRect(0, horizon, width, height - horizon);

    // 湖面波光：金色与青色的像素短横线缓慢漂移
    for (let row = 0; row < 5; row += 1) {
      const y = horizon + px * (1 + row * 1.4);
      const drift = Math.round(Math.sin(elapsed * (0.4 + row * 0.12) + row) * 3) * px;
      const count = 7 - row;
      for (let i = 0; i < count; i += 1) {
        const baseX = ((i + 0.5) / count) * width + drift + (row % 2 ? px * 3 : -px * 2);
        const length = px * (2 + ((i + row) % 3));
        ctx.globalAlpha = 0.22 + 0.12 * Math.sin(elapsed * 0.9 + i + row);
        ctx.fillStyle = row % 2 ? "#ffd45a" : "#5ad7ff";
        ctx.fillRect(Math.round(baseX), Math.round(y), length, Math.max(2, px * 0.5));
      }
    }
    ctx.globalAlpha = 1;

    // 山间暖灯
    for (const lamp of LAMPS) {
      const glow = 0.55 + 0.45 * Math.sin(elapsed * 1.6 + lamp.phase);
      ctx.globalAlpha = 0.35 + glow * 0.5;
      ctx.fillStyle = "#ffc76b";
      ctx.fillRect(Math.round(lamp.x * width), Math.round(lamp.y * height), px, px);
    }
    ctx.globalAlpha = 1;

    // 漂过的像素音符
    for (const note of NOTES) {
      const xNorm = ((note.x + elapsed * note.speed) % 1.15) - 0.075;
      const x = Math.round(xNorm * width);
      const y = Math.round((note.y + Math.sin(elapsed * 0.8 + note.phase) * 0.025) * height);
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(elapsed * 1.2 + note.phase);
      ctx.fillStyle = note.cyan ? "#5ad7ff" : "#ffd45a";
      // 用像素方块拼一个八分音符
      ctx.fillRect(x, y, px * 0.7, px * 2);
      ctx.fillRect(x, y, px * 1.6, px * 0.7);
      ctx.fillRect(x + px * 1.1, y - px * 0.8, px * 0.5, px * 1.4);
    }
    ctx.globalAlpha = 1;

    // 小橘猫：跟随节拍轻轻起伏，偶尔眨眼
    const petPixel = Math.max(px * 0.85, 5);
    const petWidth = PET_SPRITE[0].length * petPixel;
    const petX = Math.max(petPixel * 2, width * 0.13 - petWidth / 2);
    const bob = Math.round(Math.sin(elapsed * 2.1) * petPixel * 0.45);
    const petY = height - petPixel * (PET_SPRITE.length + 5) + bob;
    const blinking = elapsed % 3.4 > 3.24;
    for (let row = 0; row < PET_SPRITE.length; row += 1) {
      const line = PET_SPRITE[row];
      for (let col = 0; col < line.length; col += 1) {
        const key = line[col];
        if (key === ".") continue;
        ctx.fillStyle =
          key === "e" && blinking ? PET_PALETTE.c : PET_PALETTE[key];
        ctx.fillRect(
          Math.round(petX + col * petPixel),
          Math.round(petY + row * petPixel),
          Math.ceil(petPixel),
          Math.ceil(petPixel),
        );
      }
    }

    // 小猫脚下的草坡光斑
    ctx.fillStyle = "rgba(90, 215, 255, 0.12)";
    ctx.fillRect(Math.round(petX - petPixel * 2), height - petPixel * 4, petWidth + petPixel * 4, petPixel);
  });

  return (
    <div className="stage-theme tune-theme">
      <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />
      <div className="tune-scanlines" aria-hidden="true" />
      <div className="tune-lyrics">
        {activeLine ? (
          <div className="tune-line" key={activeLine.index}>
            <span className="tune-tag" aria-hidden="true">
              ♪ NOW SINGING
            </span>
            <StageWords line={activeLine} getTime={getTime} className="tune-words" />
          </div>
        ) : (
          <p className="stage-theme-idle is-pixel">♪ 间奏中，听一段像素夜曲…</p>
        )}
      </div>
    </div>
  );
}

export default memo(TuneTheme);
