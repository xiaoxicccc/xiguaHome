import type { ParsedLyrics } from "./lrc";

export interface StageWord {
  text: string;
  startTime: number;
  endTime: number;
}

export interface StageLine {
  index: number;
  fullText: string;
  translation: string;
  startTime: number;
  endTime: number;
  words: StageWord[];
}

// These labels and accents belong only to the player controls.
const styles = [
  ["partita", "云阶", "歌词逐行向右下方铺成阶梯", "#ffd068"],
  ["cadenza", "心象", "散开的字随歌声浮起、发光、远去", "#ffc471"],
  ["fume", "浮名", "沿着一页铺开的长诗逐字移动", "#ffe098"],
  ["claddagh", "回环", "旋转的环形字轨，前后两句遥相呼应", "#a4e8df"],
  ["monet", "莫奈", "唱片海报和柔光渐变歌词", "#ffbbaa"],
  ["pendolo", "时计", "齿轮转动，句子沿表盘依次就位", "#b3d9fa"],
  ["cappella", "群唱", "一来一回的对话气泡", "#99d8fe"],
  ["diorama", "镜台", "在发光的几何空间中穿行", "#d6eeff"],
  ["miro", "米偌", "流线背景上的手写歌词", "#ffcd8d"],
  ["metaphor", "隐喻", "纸墨反相，视角跟着字句跳切", "#ff7456"],
  ["tune", "调谐", "字符画场景里漂过的像素歌词，有个小角色陪你听", "#ffd45a"],
  ["sonnet", "商籁", "短线、边框与镂空巨字轮番铺开，歌词像被排进一页页翻动的诗稿", "#e8c98a"],
  ["tempera", "凝彩", "成片的色块与细密网点缓缓重组，歌词压过颜色时翻出反色", "#d9482e"],
  ["lumiere", "绘光", "体积光穿过烟雾与浮尘，歌词像被光一点点照亮的刻字", "#e3d8a6"],
  ["hanabi", "花火", "烟花、色块字与贴纸拼贴的日系 PV", "#ff5fa2"],
  ["machi", "町景", "暮色里的微缩街景，窗灯与电车陪你把歌听完", "#ffb45e"],
  ["nebbia", "雾笺", "雾气与水汽玻璃，未唱的词模糊，唱到才慢慢显影", "#b9d4dd"],
  ["classic", "流光", "逐词发光的错落排版", "#8fe6d4"],
  ["tilt", "倾诉", "放大斜体的上下错字", "#f6cd7e"],
  ["still", "静止", "极简的三行聚焦", "#e9dfc9"],
] as const;

export type StageThemeKey = (typeof styles)[number][0];
export const STAGE_THEMES = styles.map(([key, name, caption, accent]) => ({
  key,
  name,
  caption,
  accent,
}));

/** 空的 words 表示只有行时间，交给 Folia 的原始 LRC 解析流程补全。 */
export function buildStageLines(parsed: ParsedLyrics, duration: number): StageLine[] {
  const source = parsed.synced;
  return source.map((line, index) => {
    const next = source[index + 1];
    const marks = line.wordMarks;
    const tail = marks?.at(-1);
    const bound = next?.time ?? (duration > line.time ? duration : line.time + 5);
    const naturalEnd = tail && !tail.text ? tail.time : bound;
    let endTime = Math.min(bound, naturalEnd);
    if (duration > 0) endTime = Math.min(endTime, duration);
    endTime = Math.max(endTime, line.time + 0.01);
    const timed = marks
      ?.map((m, j) => ({
        text: m.text,
        startTime: Math.max(line.time, m.time),
        endTime: Math.min(endTime, marks[j + 1]?.time ?? endTime),
      }))
      .filter((m) => m.text);
    return {
      index,
      fullText: line.text,
      translation: line.translated || "",
      startTime: line.time,
      endTime,
      words: timed?.length && timed.every((word) => word.endTime > word.startTime) ? timed : [],
    };
  });
}
