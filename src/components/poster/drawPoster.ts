import type { MatchSummary, PlayerData } from "../../api/types";
import type { PlayerSummary } from "../../lib/summary";
import { sideStats, WIN_RESULTS } from "../../lib/summary";
import { formatDuration, pct, timeAgo } from "../../lib/format";

export interface PosterModel {
  data: PlayerData;
  stats: PlayerSummary;
  matches: MatchSummary[];
  mvpCount: number;
  svpCount: number;
}

/** 海报配色与字体，跟随动物岛式的奶油底 + 薄荷绿 */
const P = {
  pad: 64,
  bg: "#f8f8f0",
  panel: "#fffdf5",
  line: "#e8e2d6",
  border: "#dcd8d1",
  text: "#794f27",
  strong: "#4f341a",
  muted: "#9f927d",
  soft: "#b8ab95",
  teal: "#19c8b9",
  tealSoft: "rgba(25, 200, 185, 0.10)",
  green: "#6fba2c",
  red: "#e05a5a",
  gold: "#c98a00",
  goldSoft: "#fbf0c8",
  blue: "#4a90d9",
  font: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  num: '"Nunito", "Noto Sans SC", sans-serif',
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

interface TextOptions {
  size?: number;
  weight?: number;
  color?: string;
  font?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: TextOptions = {},
): number {
  const {
    size = 24,
    weight = 400,
    color = P.text,
    font = P.font,
    align = "left",
    baseline = "alphabetic",
  } = options;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

/** 名字过长时逐步缩小字号，保证不超出给定宽度 */
function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
  font: string,
): number {
  let current = size;
  ctx.font = `${weight} ${current}px ${font}`;
  while (current > 28 && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    ctx.font = `${weight} ${current}px ${font}`;
  }
  return current;
}

/** 奶油底上的细波点，呼应组件库 Background */
function paintDots(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "rgba(196, 184, 158, 0.30)";
  for (let y = 14; y < h; y += 28) {
    for (let x = 14; x < w; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawPoster(canvas: HTMLCanvasElement, model: PosterModel): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const pad = P.pad;
  const innerW = W - pad * 2;
  const { data, stats, matches, mvpCount, svpCount } = model;

  // 背景与氛围光
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  paintDots(ctx, W, H);

  const glow = ctx.createRadialGradient(900, 20, 0, 900, 20, 620);
  glow.addColorStop(0, "rgba(25, 200, 185, 0.16)");
  glow.addColorStop(1, "rgba(25, 200, 185, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 顶部品牌
  roundRect(ctx, pad, pad, 44, 44, 12);
  ctx.fillStyle = P.teal;
  ctx.fill();
  drawText(ctx, "海", pad + 22, pad + 23, {
    size: 24,
    weight: 800,
    color: "#ffffff",
    align: "center",
    baseline: "middle",
  });
  drawText(ctx, "西瓜的家", pad + 60, pad + 20, { size: 26, weight: 800, color: P.strong });
  drawText(ctx, "ARAM MAYHEM · 战绩海报", pad + 60, pad + 50, { size: 17, color: P.muted });
  drawText(ctx, "海克斯大乱斗战绩海报", W - pad, pad + 38, {
    size: 18,
    color: P.soft,
    align: "right",
  });

  ctx.fillStyle = P.line;
  ctx.fillRect(pad, pad + 78, innerW, 2);

  // 玩家信息
  const name = String(data.gameName ?? "");
  const nameSize = fitSize(ctx, name, 460, 58, 800, P.font);
  const nameWidth = drawText(ctx, name, pad, 246, {
    size: nameSize,
    weight: 800,
    color: P.strong,
  });
  drawText(ctx, `#${data.tagLine ?? ""}`, pad + nameWidth + 10, 244, {
    size: 26,
    color: P.muted,
  });
  drawText(ctx, `${data.platformId ?? ""} · 最近对局 ${timeAgo(matches[0]?.gameCreationTime ?? "")}`, pad, 286, {
    size: 19,
    color: P.muted,
  });

  const score = data.performanceScore;
  const comment = data.performanceComment?.join(" · ") || "暂无评价";
  drawText(ctx, `综合评价 ${score ?? "—"}/100`, pad, 328, { size: 21, weight: 700, color: P.text });
  const commentSize = fitSize(ctx, comment, 400, 19, 700, P.font);
  ctx.font = `700 ${commentSize}px ${P.font}`;
  const commentWidth = ctx.measureText(comment).width;
  roundRect(ctx, pad + 196, 304, commentWidth + 32, 38, 10);
  ctx.fillStyle = P.goldSoft;
  ctx.fill();
  drawText(ctx, comment, pad + 212, 324, {
    size: commentSize,
    weight: 700,
    color: P.gold,
    baseline: "middle",
  });

  // 隐藏分卡片
  const ratingX = W - pad - 310;
  roundRect(ctx, ratingX, 168, 310, 152, 18);
  ctx.fillStyle = P.tealSoft;
  ctx.fill();
  ctx.strokeStyle = "rgba(25, 200, 185, 0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  drawText(ctx, "预估海斗隐藏分", ratingX + 24, 206, { size: 19, color: P.muted });
  const ratingWidth = drawText(ctx, String(data.rating ?? "—"), ratingX + 24, 276, {
    size: 62,
    weight: 800,
    color: P.teal,
    font: P.num,
  });
  drawText(ctx, `±${data.marginOfError ?? "—"}`, ratingX + 34 + ratingWidth, 270, {
    size: 19,
    color: P.muted,
    font: P.num,
  });
  drawText(
    ctx,
    `参考 ${data.rating - data.marginOfError} – ${data.rating + data.marginOfError}`,
    ratingX + 24,
    302,
    { size: 16, color: P.soft },
  );

  // 近期战绩
  const recent = matches.slice(0, 12);
  const recentPlayed = recent.filter((match) => match.matchResult !== 6);
  const recentWins = recentPlayed.filter((match) => WIN_RESULTS.has(match.matchResult)).length;
  const recentRate = recentPlayed.length ? (recentWins / recentPlayed.length) * 100 : NaN;
  const winY = 360;
  const winH = 212;

  roundRect(ctx, pad, winY, innerW, winH, 18);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawText(ctx, "近期战绩", pad + 24, winY + 42, { size: 20, weight: 700, color: P.text });
  drawText(
    ctx,
    `近 ${recentPlayed.length} 局 · ${recentWins} 胜 ${recentPlayed.length - recentWins} 负`,
    W - pad - 24,
    winY + 42,
    { size: 18, color: P.muted, align: "right" },
  );

  const rateWidth = drawText(ctx, pct(recentRate), pad + 24, winY + 104, {
    size: 52,
    weight: 800,
    color: P.teal,
    font: P.num,
  });
  drawText(ctx, "胜率", pad + 36 + rateWidth, winY + 102, { size: 18, color: P.muted });

  const gap = 6;
  const barX = pad + 24;
  const barW = innerW - 48;
  const slot = (barW - gap * (recent.length - 1)) / Math.max(1, recent.length);
  recent.forEach((match, index) => {
    const x = barX + index * (slot + gap);
    const color =
      match.matchResult === 6
        ? "#ded5c2"
        : WIN_RESULTS.has(match.matchResult)
          ? P.green
          : P.red;
    roundRect(ctx, x, winY + 124, slot, 14, 7);
    ctx.fillStyle = color;
    ctx.fill();
  });

  drawText(
    ctx,
    `总场次 ${stats.total} · 场均 KDA ${stats.kda.toFixed(2)} · 参团率 ${pct(stats.avgShares.kp)}`,
    pad + 24,
    winY + 182,
    { size: 18, color: P.muted },
  );
  drawText(
    ctx,
    mvpCount || svpCount ? `MVP ${mvpCount} 次 · SVP ${svpCount} 次` : "",
    W - pad - 24,
    winY + 182,
    { size: 18, color: P.gold, align: "right" },
  );

  // 数据统计
  const statsTitleY = 626;
  roundRect(ctx, pad, statsTitleY - 18, 6, 20, 3);
  ctx.fillStyle = P.teal;
  ctx.fill();
  drawText(ctx, "数据统计", pad + 16, statsTitleY, { size: 20, weight: 700, color: P.text });

  const cells: [string, string][] = [
    ["场均 KDA", stats.kda.toFixed(2)],
    ["胜率", pct(stats.winRate)],
    ["参团率", pct(stats.avgShares.kp)],
    ["伤害转化", pct(stats.avgConversion)],
    ["伤害占比", pct(stats.avgShares.damage)],
    ["承伤占比", pct(stats.avgShares.taken)],
    ["经济占比", pct(stats.avgShares.gold)],
    ["平均时长", formatDuration(stats.avgDuration)],
  ];
  const cellGap = 16;
  const cellW = (innerW - cellGap * 3) / 4;
  const cellH = 96;
  cells.forEach(([label, value], index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = pad + col * (cellW + cellGap);
    const y = statsTitleY + 18 + row * (cellH + cellGap);
    roundRect(ctx, x, y, cellW, cellH, 14);
    ctx.fillStyle = P.panel;
    ctx.fill();
    ctx.strokeStyle = P.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, value, x + 18, y + 50, { size: 34, weight: 800, color: P.strong, font: P.num });
    drawText(ctx, label, x + 18, y + 78, { size: 16, color: P.muted });
  });

  // 红蓝方表现
  const side = sideStats(matches);
  const sideY = statsTitleY + 18 + cellH * 2 + cellGap + 26;
  const sideH = 196;
  roundRect(ctx, pad, sideY, innerW, sideH, 18);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawText(ctx, "红蓝方表现", pad + 24, sideY + 40, { size: 20, weight: 700, color: P.text });
  drawText(ctx, "场次", pad + 404, sideY + 40, { size: 16, color: P.soft });
  drawText(ctx, "占比", pad + 590, sideY + 40, { size: 16, color: P.soft });
  drawText(ctx, "胜率", W - pad - 24, sideY + 40, {
    size: 16,
    color: P.soft,
    align: "right",
  });

  const totalSide = side.blue + side.red;
  const sideRows: [string, number, number, string][] = [
    ["蓝色方", side.blue, side.blueWins, P.blue],
    ["红色方", side.red, side.redWins, P.red],
  ];
  sideRows.forEach(([label, count, wins, color], index) => {
    const y = sideY + 86 + index * 58;
    roundRect(ctx, pad + 20, y - 22, innerW - 40, 44, 12);
    ctx.fillStyle = index === 0 ? "rgba(74, 144, 217, 0.08)" : "rgba(224, 90, 90, 0.08)";
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pad + 40, y, 5, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, label, pad + 56, y + 7, { size: 19, weight: 700, color: P.text });
    drawText(ctx, `${count} 场`, pad + 404, y + 7, { size: 18, color: P.muted });
    drawText(ctx, pct(totalSide ? (count / totalSide) * 100 : NaN), pad + 590, y + 7, {
      size: 18,
      color: P.muted,
    });
    const rate = count ? (wins / count) * 100 : NaN;
    drawText(ctx, pct(rate), W - pad - 40, y + 7, {
      size: 22,
      weight: 800,
      color: Number.isFinite(rate) && rate >= 50 ? P.green : P.red,
      align: "right",
      font: P.num,
    });
  });

  // 底部说明
  const now = new Date();
  const pad2 = (value: number) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  drawText(ctx, `${stamp} 生成`, pad, H - pad, { size: 16, color: P.soft });
  drawText(ctx, "数据来源 AramKit 公开数据 · 非官方", W - pad, H - pad, {
    size: 16,
    color: P.soft,
    align: "right",
  });
}
