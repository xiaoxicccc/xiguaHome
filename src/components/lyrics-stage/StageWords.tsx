import { useEffect, useRef, type CSSProperties } from "react";
import type { StageLine } from "../../lib/lyricsStage";

interface StageWordsProps {
  line: StageLine;
  getTime: () => number;
  className?: string;
  wordClassName?: string;
}

interface WordProgressRefs {
  spans: (HTMLSpanElement | null)[];
  root: HTMLDivElement | null;
}

/**
 * 全屏主题共用的逐词歌词：每帧只更新每个词上的 CSS 变量 --p（0→1），
 * 具体的发光、模糊、错位效果交给各主题 CSS，不触发 React 重渲染。
 */
export default function StageWords({
  line,
  getTime,
  className,
  wordClassName,
}: StageWordsProps) {
  const refs = useRef<WordProgressRefs>({ spans: [], root: null });
  const words = line.words.length
    ? line.words
    : [{ text: line.fullText, startTime: line.startTime, endTime: line.endTime }];

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const time = getTime();
      const { spans } = refs.current;
      for (let index = 0; index < words.length; index += 1) {
        const span = spans[index];
        if (!span) continue;
        const word = words[index];
        const duration = Math.max(word.endTime - word.startTime, 0.05);
        const progress = Math.min(1, Math.max(0, (time - word.startTime) / duration));
        span.style.setProperty("--p", progress.toFixed(3));
      }
      const last = words[words.length - 1];
      if (refs.current.root && last) {
        const duration = Math.max(last.endTime - line.startTime, 0.05);
        const lineProgress = Math.min(
          1,
          Math.max(0, (time - line.startTime) / duration),
        );
        refs.current.root.style.setProperty("--line-p", lineProgress.toFixed(3));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [line, words, getTime]);

  return (
    <div
      ref={(node) => {
        refs.current.root = node;
      }}
      className={`stage-words${className ? ` ${className}` : ""}`}
    >
      {words.map((word, index) => (
        <span
          key={`${index}-${word.text}`}
          ref={(node) => {
            refs.current.spans[index] = node;
          }}
          className={`stage-word${wordClassName ? ` ${wordClassName}` : ""}`}
          style={{ "--p": 0, "--i": index } as CSSProperties}
        >
          {word.text}
        </span>
      ))}
    </div>
  );
}
