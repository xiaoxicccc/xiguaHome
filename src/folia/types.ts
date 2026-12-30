// 移植自 Folia（AGPL-3.0）的可视化运行时所需的最小类型子集
import type { LineRenderHints } from './utils/lyrics/renderHints';

export interface LyricRuby {
  text: string;
  startTime: number;
  endTime: number;
}

export interface LyricSyllable {
  text: string;
  startTime: number;
  endTime: number;
  endsWithSpace?: boolean;
  ruby?: LyricRuby[];
  obscene?: boolean;
  emptyBeat?: number;
}

export interface Word {
  text: string;
  startTime: number;
  endTime: number;
  syllables?: LyricSyllable[];
}

export interface Line {
  words: Word[];
  startTime: number;
  endTime: number;
  fullText: string;
  translation?: string;
  romanization?: string;
  id?: string;
  songPart?: string;
  blockIndex?: number;
  renderHints?: LineRenderHints;
  isChorus?: boolean;
  chorusEffect?: 'bars' | 'circles' | 'beams';
  wordSegments?: string[];
  autoWordSegments?: string[];
}

export interface Theme {
  name: string;
  backgroundColor: string;
  primaryColor: string;
  accentColor: string;
  secondaryColor: string;
  fontStyle: 'sans' | 'serif' | 'mono';
  fontFamily?: string;
  fontFamilyStack?: string[];
  fontWeight?: number;
  animationIntensity: 'calm' | 'normal' | 'chaotic';
  wordColors?: { word: string; color: string }[];
  lyricsIcons?: string[];
  provider?: string;
  description?: string;
}

export type LyricRenderScale = 0.5 | 0.75 | 1 | 1.5 | 2;
export type LyricAntialias = 'auto' | 'on' | 'off';

export interface LyricRenderQuality {
  scale: LyricRenderScale;
  antialias: LyricAntialias;
}

export interface LyricRenderOverride {
  scale: 'global' | LyricRenderScale;
  antialias: 'global' | 'on' | 'off';
}

// 原版用 framer-motion 的 MotionValue，这里只依赖每帧读取的 get()
export interface MotionValueLike<T> {
  get(): T;
}

export interface AudioBands {
  bass: MotionValueLike<number>;
  lowMid: MotionValueLike<number>;
  mid: MotionValueLike<number>;
  vocal: MotionValueLike<number>;
  treble: MotionValueLike<number>;
}

export type LumiereRenderQuality = 'full' | 'balanced' | 'low';

export interface LumiereTuning {
  /** 分辨率与抗锯齿覆盖，默认跟随全局挡位 */
  render: LyricRenderOverride;
  /** 光强倍率, 0.3..2. */
  lightIntensity: number;
  /** 随音乐变亮, 0..2 (0 = 不随音乐变). */
  audioResponse: number;
  /** 烟雾浓度, 0..2. */
  fogDensity: number;
  /** 暗场强度, 0..1 */
  darkField: number;
  /** 浮尘数量, 0..2. */
  moteAmount: number;
  /** 图形辉光, 0..2. */
  bloom: number;
  /** 文字辉光, 0..2. */
  textBloom: number;
  /** 未唱字透明度, 0.05..0.6. */
  unlitOpacity: number;
  /** 邻行：1 = 上一行 + 当前行，2 = 上一行 + 当前行 + 下一行. */
  windowNeighbors: 1 | 2;
  /** 崩解强度, 0..2. */
  decay: number;
  /** 背景歌词亮度, 0..2 (0 = 关). */
  echo: number;
  /** 烟雾细节（倍频数）, integer 2..6. */
  fogOctaves: number;
  /** 线稿. */
  lineArt: boolean;
  /** 前景散景. */
  frontBokeh: boolean;
  /** 所有换位都走轨迹线. */
  trails: boolean;
  /** 隐藏所有歌词换位的轨迹线，保留字的飞行与轨迹过渡. */
  hideTrails: boolean;
  /** 轨迹过渡：段落之间也在同一个光场里交接. */
  seamlessTransitions: boolean;
  /** 画框. */
  overlayFrame: boolean;
  /** 仅显示歌词文字. */
  textOnly: boolean;
  /** 关键字着色（主题 wordColors）. */
  keywordColors: boolean;
  /** 主题图标（主题 lyricsIcons 画成线稿）. */
  themeIcons: boolean;
  /** 主题色占比, 0..1. */
  themeColorMix: number;
  /** 画质. */
  renderQuality: LumiereRenderQuality;
}

export const DEFAULT_LUMIERE_TUNING: LumiereTuning = {
  render: { scale: 'global', antialias: 'global' },
  lightIntensity: 1,
  audioResponse: 1,
  fogDensity: 1,
  darkField: 0.75,
  moteAmount: 1,
  bloom: 1,
  textBloom: 1,
  unlitOpacity: 0.22,
  windowNeighbors: 2,
  decay: 1,
  echo: 1,
  fogOctaves: 5,
  lineArt: true,
  frontBokeh: true,
  trails: true,
  hideTrails: false,
  seamlessTransitions: true,
  overlayFrame: true,
  textOnly: false,
  keywordColors: true,
  themeIcons: true,
  themeColorMix: 0.3,
  renderQuality: 'full',
};
