import { memo } from "react";
import { createSeededRandom } from "./stageMath";
import StageWords from "./StageWords";
import type { StageThemeProps } from "./types";
import { useStageCanvas } from "./useStageCanvas";

const random = createSeededRandom(88990817);

/** 横向漂移的雾团 */
const FOGS = Array.from({ length: 7 }, () => ({
  x: random(),
  y: 0.15 + random() * 0.75,
  radius: 0.3 + random() * 0.32,
  speed: 0.05 + random() * 0.08,
  drift: 0.06 + random() * 0.08,
  phase: random() * Math.PI * 2,
  alpha: 0.12 + random() * 0.14,
}));

/** 细雨 */
const RAIN = Array.from({ length: 46 }, () => ({
  x: random(),
  y: random(),
  speed: 0.32 + random() * 0.28,
  length: 14 + random() * 26,
  alpha: 0.1 + random() * 0.16,
}));

/** 水汽玻璃上滑落的水珠 */
const DROPS = Array.from({ length: 18 }, () => ({
  x: random(),
  y: random(),
  radius: 2.5 + random() * 6,
  speed: 0.018 + random() * 0.03,
  sway: 0.2 + random() * 0.5,
  phase: random() * Math.PI * 2,
  trail: 30 + random() * 90,
}));

/** 雾笺：青灰雾气、细雨与水汽玻璃，未唱的词像被雾遮住的字迹慢慢显影 */
function NebbiaTheme({ activeLine, getTime }: StageThemeProps) {
  const canvasRef = useStageCanvas(({ ctx, width, height, elapsed }) => {
    // 冷色雾面底色
    const base = ctx.createLinearGradient(0, 0, 0, height);
    base.addColorStop(0, "#7c8f99");
    base.addColorStop(0.46, "#a7b8bd");
    base.addColorStop(1, "#475962");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    // 远处的天光
    const glow = ctx.createRadialGradient(
      width * 0.32,
      height * 0.24,
      0,
      width * 0.32,
      height * 0.24,
      height * 0.75,
    );
    glow.addColorStop(0, "rgba(242, 250, 252, 0.34)");
    glow.addColorStop(1, "rgba(242, 250, 252, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // 雾团：多层柔光横向漂移
    const unit = Math.max(width, height);
    for (const fog of FOGS) {
      const cx =
        ((((fog.x + elapsed * fog.speed) % 1.3) + 1.3) % 1.3 - 0.15) * width +
        Math.sin(elapsed * 0.25 + fog.phase) * fog.drift * width;
      const cy = fog.y * height;
      const radius = unit * fog.radius;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, `rgba(240, 247, 250, ${fog.alpha.toFixed(3)})`);
      gradient.addColorStop(0.55, `rgba(232, 242, 246, ${(fog.alpha * 0.45).toFixed(3)})`);
      gradient.addColorStop(1, "rgba(232, 242, 246, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }

    // 细雨丝
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    for (const rain of RAIN) {
      const x = rain.x * width;
      const y =
        ((((rain.y + elapsed * rain.speed) % 1.12) + 1.12) % 1.12 - 0.06) * height;
      ctx.globalAlpha = rain.alpha;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - rain.length * 0.28, y + rain.length);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 玻璃水珠与滑落水痕
    for (const drop of DROPS) {
      const x =
        (drop.x + Math.sin(elapsed * drop.sway + drop.phase) * 0.006) * width;
      const y =
        ((((drop.y + elapsed * drop.speed) % 1.16) + 1.16) % 1.16 - 0.08) * height;
      const radius = drop.radius;

      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
      ctx.fillRect(x - radius * 0.22, y - drop.trail, radius * 0.44, drop.trail);

      const dropGradient = ctx.createRadialGradient(
        x - radius * 0.3,
        y - radius * 0.35,
        radius * 0.1,
        x,
        y,
        radius,
      );
      dropGradient.addColorStop(0, "rgba(255, 255, 255, 0.6)");
      dropGradient.addColorStop(0.6, "rgba(216, 234, 240, 0.24)");
      dropGradient.addColorStop(1, "rgba(164, 188, 197, 0.06)");
      ctx.fillStyle = dropGradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return (
    <div className="stage-theme nebbia-theme">
      <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />
      <div className="nebbia-frost" aria-hidden="true" />
      <div className="nebbia-lyrics">
        {activeLine ? (
          <div className="nebbia-line" key={activeLine.index}>
            <StageWords line={activeLine} getTime={getTime} className="nebbia-words" />
          </div>
        ) : (
          <p className="stage-theme-idle is-cool">♪ 雾里只剩旋律…</p>
        )}
      </div>
    </div>
  );
}

export default memo(NebbiaTheme);
