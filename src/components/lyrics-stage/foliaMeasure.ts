import { STAGE_FONT_STACK } from "../../lib/lyricsStage";

let measureContext: CanvasRenderingContext2D | null = null;

/** 用 Canvas 测量歌词文本宽度，供 Classic / Tilt 排版使用 */
export function measureStageText(text: string, pxSize: number, fontSpec: string): number {
  if (typeof document === "undefined") return text.length * pxSize * 0.6;
  if (!measureContext) measureContext = document.createElement("canvas").getContext("2d");
  if (!measureContext) return text.length * pxSize * 0.6;
  measureContext.font = fontSpec;
  return measureContext.measureText(text).width;
}

export function stageFontSpec(pxSize: number, fontWeight: number, italic = false): string {
  return `${italic ? "italic " : ""}${fontWeight} ${pxSize}px ${STAGE_FONT_STACK}`;
}
