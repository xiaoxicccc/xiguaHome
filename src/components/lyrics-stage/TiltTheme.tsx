import { useMemo, type CSSProperties } from "react";
import type { FoliaTheme, StageLine } from "../../lib/lyricsStage";
import { measureStageText, stageFontSpec } from "./foliaMeasure";
import { splitIntoSentences } from "./foliaSentence";

interface TiltThemeProps {
  activeLine: StageLine;
  time: number;
  theme: FoliaTheme;
  viewportWidth: number;
}

interface TiltSegment {
  text: string;
  isTilt: boolean;
  isShortLastLine: boolean;
}

interface TiltLayout {
  segments: TiltSegment[];
  scaleMultiplier: number;
}

interface CharTiming {
  startTime: number;
  endTime: number;
}

const REM_PX = 16;
const CHAR_REF_LENGTH = 20;
const LOG_OFFSET = 4;
const LINE_THRESHOLDS = [0.45, 1.05, 1.7];
const RESPLIT_THRESHOLD = 1.6;
const SCALE_FLOOR_NORMAL = 0.55;
const SCALE_FLOOR_TILT = 0.5;
const SPLIT_PROBABILITY = 1;
const TILT_STYLE_PROBABILITY = 0.75;

const graphemeSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(text: string): string[] {
  if (!graphemeSegmenter) return [...text];
  return Array.from(graphemeSegmenter.segment(text), (item) => item.segment);
}

function seededRandom(seed: number, offset: number): number {
  const x = Math.sin(seed * 1000 + offset) * 10000;
  return x - Math.floor(x);
}

function determineLineCount(charCount: number, seed: number): number {
  const normalized = Math.log(charCount + LOG_OFFSET) / Math.log(CHAR_REF_LENGTH + LOG_OFFSET);
  const jitter = seededRandom(seed, 1) * 0.6 + 0.7;
  const score = normalized * jitter * SPLIT_PROBABILITY;
  if (score < LINE_THRESHOLDS[0]) return 1;
  if (score < LINE_THRESHOLDS[1]) return 2;
  if (score < LINE_THRESHOLDS[2]) return 3;
  return 4;
}

/** 移植 Folia Tilt 的布局算法：按歌句长度分 1-4 行，并随机挑一行做成大号斜体错字 */
function buildTiltLayout(
  fullText: string,
  lineSeed: number,
  theme: FoliaTheme,
  viewportWidth: number,
): TiltLayout {
  const availableWidth = Math.max(320, viewportWidth) * 0.85;
  const measureMaxPx = Math.max(viewportWidth * 0.06875, 5.625 * REM_PX);
  const normalFontSpec = stageFontSpec(measureMaxPx, theme.fontWeight);
  const tiltFontSpec = stageFontSpec(measureMaxPx, theme.lightWeight, true);
  const measureAtSize = (text: string, fontSpec: string) =>
    measureStageText(text, measureMaxPx, fontSpec) || text.length * measureMaxPx * 0.6;

  const charCount = fullText.trim().length;
  const isEllipsisOnly = /^[\s.…·。]+$/.test(fullText.trim());
  let mergedSegments: string[];
  if (isEllipsisOnly) {
    mergedSegments = [fullText];
  } else {
    mergedSegments = splitIntoSentences(fullText, determineLineCount(charCount, lineSeed));
  }

  const candidates: number[] = [];
  mergedSegments.forEach((_, index) => {
    if (seededRandom(lineSeed, 100 + index) < TILT_STYLE_PROBABILITY) candidates.push(index);
  });
  let finalTiltIndex = -1;
  if (candidates.length > 0) {
    finalTiltIndex = candidates[Math.floor(seededRandom(lineSeed, 200) * candidates.length)];
  }

  const segments: TiltSegment[] = mergedSegments.map((text, index) => ({
    text: text.trim(),
    isTilt: index === finalTiltIndex,
    isShortLastLine: false,
  }));

  const markShortLastLine = (items: TiltSegment[]): TiltSegment[] => {
    if (items.length < 2) return items;
    const last = items[items.length - 1];
    if (last.isTilt || last.text.length > 2) return items;
    const prev = items[items.length - 2];
    if (last.text.length * 2 <= prev.text.length) {
      items[items.length - 1] = { ...last, isShortLastLine: true };
    }
    return items;
  };

  const widest = (items: TiltSegment[], tilt: boolean) => {
    const spec = tilt ? tiltFontSpec : normalFontSpec;
    return items
      .filter((item) => item.isTilt === tilt)
      .map((item) => ({ text: item.text, width: measureAtSize(item.text, spec) }))
      .sort((a, b) => b.width - a.width)[0];
  };

  const widestTiltEntry = widest(segments, true);
  const widestNormalEntry = widest(segments, false);
  const tiltWidth = widestTiltEntry?.width ?? 0;
  const normalWidth = widestNormalEntry?.width ?? 0;
  const maxOverflow = Math.max(
    tiltWidth > 0 ? tiltWidth / availableWidth : 0,
    normalWidth > 0 ? normalWidth / availableWidth : 0,
  );
  let scaleMultiplier = 1;

  if (maxOverflow > 1) {
    if (maxOverflow >= RESPLIT_THRESHOLD) {
      const targetWidth = availableWidth * (RESPLIT_THRESHOLD - 0.15);
      const totalEstWidth = measureAtSize(fullText, normalFontSpec);
      const extraSplitsNeeded = Math.min(
        4,
        Math.max(segments.length + 1, Math.ceil(totalEstWidth / targetWidth)),
      );
      if (extraSplitsNeeded > segments.length) {
        const newSegments: TiltSegment[] = splitIntoSentences(fullText, extraSplitsNeeded).map(
          (text) => ({ text: text.trim(), isTilt: false, isShortLastLine: false }),
        );
        if (newSegments.length && seededRandom(lineSeed, 300) < TILT_STYLE_PROBABILITY) {
          const picked = Math.floor(seededRandom(lineSeed, 301) * newSegments.length);
          newSegments[picked].isTilt = true;
        }
        const widestTilt = widest(newSegments, true);
        const widestNormal = widest(newSegments, false);
        let postScale = 1;
        if (widestTilt && widestTilt.width > availableWidth) {
          postScale = Math.max(SCALE_FLOOR_TILT, availableWidth / widestTilt.width);
        } else if (widestNormal && widestNormal.width > availableWidth) {
          postScale = Math.max(SCALE_FLOOR_NORMAL, availableWidth / widestNormal.width);
        }
        return { segments: markShortLastLine(newSegments), scaleMultiplier: postScale };
      }
    }
    if (tiltWidth >= normalWidth && widestTiltEntry) {
      scaleMultiplier = Math.max(SCALE_FLOOR_TILT, availableWidth / tiltWidth);
    } else if (widestNormalEntry) {
      scaleMultiplier = Math.max(SCALE_FLOOR_NORMAL, availableWidth / normalWidth);
    }
  }

  return { segments: markShortLastLine(segments), scaleMultiplier };
}

function buildCharTimings(segmentText: string, segmentStart: number, segmentEnd: number) {
  const graphemes = splitGraphemes(segmentText);
  const nonSpaceCount = graphemes.filter((item) => !/^\s+$/.test(item)).length;
  if (!nonSpaceCount) return graphemes.map(() => null);
  const totalDuration = Math.max(segmentEnd - segmentStart, 0.3);
  const average = totalDuration / nonSpaceCount;
  let index = 0;
  return graphemes.map((item): CharTiming | null => {
    if (/^\s+$/.test(item)) return null;
    const timing = {
      startTime: segmentStart + index * average,
      endTime: segmentStart + (index + 1) * average,
    };
    index += 1;
    return timing;
  });
}

function getCharPulseIntensity(time: number, timing: CharTiming): number {
  const rawDuration = Math.max(timing.endTime - timing.startTime, 0.05);
  const duration = Math.min(Math.max(rawDuration, 0.2), 0.9);
  const elapsed = time - timing.startTime;
  if (elapsed < 0) return 0;
  if (elapsed <= duration) {
    return Math.sin((elapsed / duration) * Math.PI);
  }
  const afterElapsed = elapsed - duration;
  const afterglowRamp = duration * 1.2;
  if (afterElapsed >= afterglowRamp) return 0.25;
  return 0.25 * (afterElapsed / afterglowRamp);
}

/** 倾诉主题：移植自 Folia Tilt，大小字混排、斜体错字和逐字脉冲 */
export default function TiltTheme({ activeLine, time, theme, viewportWidth }: TiltThemeProps) {
  const layout = useMemo(
    () => buildTiltLayout(activeLine.fullText, activeLine.startTime, theme, viewportWidth),
    [activeLine.fullText, activeLine.startTime, theme, viewportWidth],
  );

  const segmentTimings = useMemo(() => {
    const weights = layout.segments.map((segment) =>
      Math.max(1, [...segment.text].filter((char) => !/\s/.test(char)).length),
    );
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const totalDuration = Math.max(activeLine.endTime - activeLine.startTime, 0.4);
    let cursor = activeLine.startTime;
    return weights.map((weight, index) => {
      const start = cursor;
      const end =
        index === weights.length - 1
          ? activeLine.endTime
          : cursor + (totalDuration * weight) / totalWeight;
      cursor = end;
      return { start, end };
    });
  }, [activeLine, layout]);

  let visibleCount = 0;
  for (const timing of segmentTimings) {
    if (time >= timing.start - 0.25) visibleCount += 1;
    else break;
  }

  const baseFontScale = layout.scaleMultiplier;
  const tiltFontPx = Math.min(viewportWidth * 0.06875 * baseFontScale, 5.625 * REM_PX * baseFontScale);
  const yOffset = tiltFontPx / 6;

  return (
    <div className="folia-tilt-wrap">
      {layout.segments.map((segment, segmentIndex) => {
        const timing = segmentTimings[segmentIndex] ?? {
          start: activeLine.startTime,
          end: activeLine.endTime,
        };
        const visible = segmentIndex < visibleCount;
        const shortLastBoost = segment.isShortLastLine ? 1.18 : 1;
        const normalFontSize = `clamp(${(3.125 * baseFontScale * shortLastBoost).toFixed(3)}rem, ${(
          6.875 *
          baseFontScale *
          shortLastBoost
        ).toFixed(3)}vw, ${(5.625 * baseFontScale * shortLastBoost).toFixed(3)}rem)`;
        const tiltFontSize = `clamp(${(3.125 * baseFontScale).toFixed(3)}rem, ${(
          6.875 * baseFontScale
        ).toFixed(3)}vw, ${(5.625 * baseFontScale).toFixed(3)}rem)`;
        const graphemes = splitGraphemes(segment.text);
        const charTimings = buildCharTimings(segment.text, timing.start, timing.end);
        let visualIndex = 0;

        return (
          <div
            key={`${segmentIndex}-${segment.text}`}
            className={`folia-tilt-line${segment.isTilt ? " is-tilt" : ""}${
              visible ? " is-visible" : ""
            }`}
            style={{
              fontSize: segment.isTilt ? tiltFontSize : normalFontSize,
              color: segment.isTilt ? theme.accentColor : theme.primaryColor,
              fontStyle: segment.isTilt ? "italic" : "normal",
              fontWeight: segment.isTilt ? theme.lightWeight : theme.fontWeight,
              lineHeight: segment.isTilt ? 1.25 : 1.35,
              letterSpacing: segment.isTilt ? "0.15em" : "0.08em",
            }}
          >
            {graphemes.map((grapheme, graphemeIndex) => {
              const isSpace = /^\s+$/.test(grapheme);
              const isEven = visualIndex % 2 === 0;
              const charIndex = visualIndex;
              if (!isSpace) visualIndex += 1;
              const stagger = isEven ? -1 : 1;
              const charTiming = charTimings[graphemeIndex];
              const intensity = charTiming ? getCharPulseIntensity(time, charTiming) : 0;
              const scale = isSpace ? 1 : 1 + intensity * (segment.isTilt ? 0.18 : 0.15);
              const charY = segment.isTilt && !isSpace ? stagger * yOffset : 0;
              const charHiddenY = segment.isTilt && !isSpace ? stagger * yOffset * 2 : 0;
              const delay = visible && !isSpace ? charIndex * (segment.isTilt ? 0.05 : 0.04) : 0;

              return (
                <span
                  key={graphemeIndex}
                  className="folia-tilt-char"
                  style={
                    {
                      transitionDelay: `${delay}s`,
                      "--char-y": `${charY}px`,
                      "--char-hidden-y": `${charHiddenY}px`,
                      minWidth: isSpace ? (segment.isTilt ? "0.35em" : "0.25em") : undefined,
                    } as CSSProperties
                  }
                >
                  <span
                    className="folia-tilt-char-scale"
                    style={{ transform: `scale(${scale.toFixed(3)})` }}
                  >
                    {isSpace ? "\u00A0" : grapheme}
                  </span>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
