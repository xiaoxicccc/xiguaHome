import { useMemo, type CSSProperties } from "react";
import type { FoliaTheme, StageLine } from "../../lib/lyricsStage";
import { measureStageText, stageFontSpec } from "./foliaMeasure";

interface ClassicThemeProps {
  activeLine: StageLine;
  time: number;
  theme: FoliaTheme;
  viewportWidth: number;
}

type WordStatus = "waiting" | "active" | "passed";

interface WordPlacement {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  passedRotate: number;
  marginRight: number;
}

const JUSTIFY_OPTIONS = ["flex-start", "center", "flex-end", "space-around", "space-between"];
const ALIGN_OPTIONS = ["flex-start", "center", "flex-end"];
const BASE_SPREAD = 20;
const BASE_ROTATE = 5;
const WORD_LOOKAHEAD = 0.15;
const SPACING_MULTIPLIER = 0.7;

/** 经典主题：移植自 Folia Classic，逐词随机错落、发光、放大与飘散退场 */
export default function ClassicTheme({ activeLine, time, theme, viewportWidth }: ClassicThemeProps) {
  const words = activeLine.words.length
    ? activeLine.words
    : [{ text: activeLine.fullText, startTime: activeLine.startTime, endTime: activeLine.endTime }];

  const pxFontSize = Math.max(36, Math.min(viewportWidth * 0.06, 72));
  const seed = activeLine.startTime;
  const justify = JUSTIFY_OPTIONS[Math.floor(seed) % JUSTIFY_OPTIONS.length] || "center";
  const align = ALIGN_OPTIONS[Math.floor(seed * 2) % ALIGN_OPTIONS.length] || "center";

  const placements = useMemo<WordPlacement[]>(() => {
    const fontSpec = stageFontSpec(pxFontSize, theme.fontWeight);
    const widths = words.map((word) => measureStageText(word.text, pxFontSize, fontSpec));
    const randomFor = (wordIndex: number, offset: number) => {
      const value = Math.sin(seed + wordIndex + offset) * 10000;
      return value - Math.floor(value);
    };
    const placementOf = (wordIndex: number) => ({
      width: widths[wordIndex] ?? 0,
      x: (randomFor(wordIndex, 1) - 0.5) * BASE_SPREAD * 2,
      y: (randomFor(wordIndex, 2) - 0.5) * BASE_SPREAD * 2,
      rotate: (randomFor(wordIndex, 3) - 0.5) * BASE_ROTATE * 2,
      scale: 1.1 + randomFor(wordIndex, 4) * 0.2,
      passedRotate: (randomFor(wordIndex, 8) - 0.5) * 45,
    });

    return words.map((_, index) => {
      const pose = placementOf(index);
      const next = index + 1 < words.length ? placementOf(index + 1) : null;
      const gap = 0.05 * pxFontSize;
      const halfOverflow = (pose.width * (pose.scale * 1.4 - 1)) / 2;
      const halfOverflowNext = next ? (next.width * (next.scale * 1.4 - 1)) / 2 : 0;
      const offsetDifference = next ? pose.x - next.x : 0;
      const calculated = (halfOverflow + halfOverflowNext + offsetDifference + gap) * SPACING_MULTIPLIER;
      const minMargin = 0.12 * pxFontSize * SPACING_MULTIPLIER;
      return {
        x: pose.x,
        y: pose.y,
        rotate: pose.rotate,
        scale: pose.scale,
        passedRotate: pose.passedRotate,
        marginRight: next ? Math.max(minMargin, calculated) : 0,
      };
    });
  }, [words, pxFontSize, theme.fontWeight, seed]);

  return (
    <div className="folia-classic-float">
      <div
        className="folia-classic-line"
        style={{
          justifyContent: justify,
          alignItems: align,
          perspective: "1000px",
        }}
      >
        {words.map((word, index) => {
          const placement = placements[index];
          const status: WordStatus =
            time >= word.startTime - WORD_LOOKAHEAD && time <= word.endTime
              ? "active"
              : time > word.endTime
                ? "passed"
                : "waiting";
          const style = {
            fontSize: "clamp(2.25rem, 6vw, 4.5rem)",
            fontWeight: theme.fontWeight,
            lineHeight: 1.1,
            marginRight: `${placement.marginRight.toFixed(1)}px`,
            "--word-color": theme.primaryColor,
            "--word-accent": theme.accentColor,
            "--word-x": `${placement.x.toFixed(1)}px`,
            "--word-y": `${placement.y.toFixed(1)}px`,
            "--word-rotate": `${placement.rotate.toFixed(2)}deg`,
            "--word-scale": placement.scale.toFixed(3),
            "--word-active-scale": (placement.scale * 1.4).toFixed(3),
            "--word-passed-rotate": `${placement.passedRotate.toFixed(2)}deg`,
            "--word-wait-x": `${(placement.x + Math.sin(placement.y) * 100).toFixed(1)}px`,
            "--word-wait-y": `${(placement.y + Math.cos(placement.x) * 50).toFixed(1)}px`,
          } as CSSProperties;

          return (
            <span key={`${index}-${word.text}`} className={`folia-word is-${status}`} style={style}>
              <span className="folia-word-glow" aria-hidden="true">
                {word.text}
              </span>
              <span className="folia-word-body">{word.text}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
