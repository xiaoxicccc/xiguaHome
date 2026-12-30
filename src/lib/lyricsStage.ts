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

export interface FoliaTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  animationIntensity: "normal";
  fontWeight: number;
  lightWeight: number;
}

export type StageThemeKey =
  | "tune"
  | "sonnet"
  | "tempera"
  | "lumiere"
  | "hanabi"
  | "machi"
  | "nebbia"
  | "classic"
  | "tilt"
  | "still";

export const STAGE_FONT_STACK =
  '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif';

export interface StageThemeDef {
  key: StageThemeKey;
  name: string;
  caption: string;
  accent: string;
  theme: FoliaTheme;
}

/** 歌词主题：前七套取自 Folia（AGPL-3.0）的可视化命名，后三套为早期移植的经典主题 */
export const STAGE_THEMES: StageThemeDef[] = [
  {
    key: "tune",
    name: "调谐",
    caption: "字符画场景里漂过的像素歌词，有个小角色陪你听",
    accent: "#ffd45a",
    theme: {
      primaryColor: "#d6e6ff",
      secondaryColor: "#8fa3cf",
      accentColor: "#ffd45a",
      animationIntensity: "normal",
      fontWeight: 800,
      lightWeight: 400,
    },
  },
  {
    key: "sonnet",
    name: "商籁",
    caption: "短线、边框与镂空巨字轮番铺开，歌词像被排进一页页翻动的诗稿",
    accent: "#e8c98a",
    theme: {
      primaryColor: "#f2e7ce",
      secondaryColor: "#b8ac8f",
      accentColor: "#e8c98a",
      animationIntensity: "normal",
      fontWeight: 600,
      lightWeight: 400,
    },
  },
  {
    key: "tempera",
    name: "凝彩",
    caption: "成片的色块与细密网点缓缓重组，歌词压过颜色时翻出反色",
    accent: "#d9482e",
    theme: {
      primaryColor: "#1b1a17",
      secondaryColor: "#e0a92e",
      accentColor: "#d9482e",
      animationIntensity: "normal",
      fontWeight: 800,
      lightWeight: 500,
    },
  },
  {
    key: "lumiere",
    name: "绘光",
    caption: "体积光穿过烟雾与浮尘，歌词像被光一点点照亮的刻字",
    accent: "#e3d8a6",
    theme: {
      primaryColor: "#f7f3e1",
      secondaryColor: "#c8c09e",
      accentColor: "#fff6d6",
      animationIntensity: "normal",
      fontWeight: 800,
      lightWeight: 400,
    },
  },
  {
    key: "hanabi",
    name: "花火",
    caption: "烟花、色块字与贴纸拼贴的日系 PV",
    accent: "#ff5fa2",
    theme: {
      primaryColor: "#ffd84d",
      secondaryColor: "#5ad7ff",
      accentColor: "#ff4fa3",
      animationIntensity: "normal",
      fontWeight: 800,
      lightWeight: 400,
    },
  },
  {
    key: "machi",
    name: "町景",
    caption: "暮色里的微缩街景，窗灯与电车陪你把歌听完",
    accent: "#ffb45e",
    theme: {
      primaryColor: "#fff2dc",
      secondaryColor: "#d3a878",
      accentColor: "#ffb45e",
      animationIntensity: "normal",
      fontWeight: 700,
      lightWeight: 400,
    },
  },
  {
    key: "nebbia",
    name: "雾笺",
    caption: "雾气与水汽玻璃，未唱的词模糊，唱到才慢慢显影",
    accent: "#b9d4dd",
    theme: {
      primaryColor: "#f1f6f7",
      secondaryColor: "#b3c4ca",
      accentColor: "#d9edf3",
      animationIntensity: "normal",
      fontWeight: 600,
      lightWeight: 400,
    },
  },
  {
    key: "classic",
    name: "经典",
    caption: "逐词发光的错落排版",
    accent: "#8fe6d4",
    theme: {
      primaryColor: "#f6f1e3",
      secondaryColor: "#9fb0ab",
      accentColor: "#8fe6d4",
      animationIntensity: "normal",
      fontWeight: 700,
      lightWeight: 400,
    },
  },
  {
    key: "tilt",
    name: "倾诉",
    caption: "放大斜体的上下错字",
    accent: "#f6cd7e",
    theme: {
      primaryColor: "#f8f1e2",
      secondaryColor: "#b7ad98",
      accentColor: "#f6cd7e",
      animationIntensity: "normal",
      fontWeight: 400,
      lightWeight: 300,
    },
  },
  {
    key: "still",
    name: "静止",
    caption: "极简的三行聚焦",
    accent: "#e9dfc9",
    theme: {
      primaryColor: "#f6f1e3",
      secondaryColor: "#a8a99f",
      accentColor: "#e9dfc9",
      animationIntensity: "normal",
      fontWeight: 600,
      lightWeight: 400,
    },
  },
];

const TOKEN_REGEX =
  /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]|[^\s]/g;
const PUNCTUATION_ONLY = /^[\p{P}\p{S}]+$/u;

/** 把一句歌词切成词：英文按词、中日韩按字，标点并入前一个词 */
export function tokenizeStageLine(text: string): string[] {
  const pieces = text.match(TOKEN_REGEX) ?? [];
  const tokens: string[] = [];
  for (const piece of pieces) {
    if (PUNCTUATION_ONLY.test(piece) && tokens.length) tokens[tokens.length - 1] += piece;
    else tokens.push(piece);
  }
  return tokens;
}

function buildWords(text: string, startTime: number, endTime: number): StageWord[] {
  const tokens = tokenizeStageLine(text);
  if (!tokens.length) return [];
  const weights = tokens.map((token) => Math.max(1, [...token].length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const totalDuration = Math.max(endTime - startTime, 0.4);
  let cursor = startTime;
  return tokens.map((token, index) => {
    const wordStart = cursor;
    const isLast = index === tokens.length - 1;
    const wordEnd = isLast ? endTime : cursor + (totalDuration * weights[index]) / totalWeight;
    cursor = wordEnd;
    return { text: token, startTime: wordStart, endTime: wordEnd };
  });
}

/** 把 LRC 行级歌词补全为带行时长与逐词时间的舞台数据结构 */
export function buildStageLines(parsed: ParsedLyrics, duration: number): StageLine[] {
  const source = parsed.synced;
  return source.map((line, index) => {
    const next = source[index + 1];
    const estimated = Math.max(2.4, line.text.length * 0.24 + 1.2);
    const naturalEnd = line.time + estimated;
    let endTime = next ? Math.min(next.time, naturalEnd) : naturalEnd;
    if (duration > 0) endTime = Math.min(endTime, duration);
    endTime = Math.max(endTime, line.time + 0.4);
    return {
      index,
      fullText: line.text,
      translation: line.translated || "",
      startTime: line.time,
      endTime,
      words: buildWords(line.text, line.time, endTime),
    };
  });
}
