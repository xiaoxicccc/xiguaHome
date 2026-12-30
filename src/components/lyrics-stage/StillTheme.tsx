import type { FoliaTheme, StageLine } from "../../lib/lyricsStage";

interface StillThemeProps {
  lines: StageLine[];
  activeLine: StageLine;
  theme: FoliaTheme;
  onSeek: (time: number) => void;
}

/** 静止主题：移植自 Folia Still，只展示上一句、当前句、下一句三行 */
export default function StillTheme({ lines, activeLine, theme, onSeek }: StillThemeProps) {
  const visibleLines = [
    lines[activeLine.index - 1],
    activeLine,
    lines[activeLine.index + 1],
  ].filter(Boolean);

  return (
    <div className="folia-still" style={{ color: theme.primaryColor }}>
      {visibleLines.map((line) => {
        const isCurrent = line.index === activeLine.index;
        return (
          <button
            key={line.index}
            type="button"
            className={`folia-still-line${isCurrent ? " is-current" : ""}`}
            onClick={() => onSeek(line.startTime)}
            aria-current={isCurrent ? "true" : undefined}
          >
            <span className="folia-still-text">{line.fullText}</span>
            {line.translation ? (
              <span className="folia-still-translation" style={{ color: theme.secondaryColor }}>
                {line.translation}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
