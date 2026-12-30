import { memo } from "react";
import StageWords from "./StageWords";
import type { StageThemeProps } from "./types";

/** 商籁：深色诗稿排版，镂空巨字与页脚标号随歌句翻页入场 */
function SonnetTheme({ track, lines, activeLine, getTime }: StageThemeProps) {
  const stanza = activeLine ? activeLine.index + 1 : 0;
  const total = Math.max(lines.length, 1);
  const serial = String(stanza || 1).padStart(2, "0");
  const mirrored = stanza % 2 === 1;

  return (
    <div className="stage-theme sonnet-theme">
      <div className="sonnet-frame" aria-hidden="true" />
      <div
        className={`sonnet-ghost${mirrored ? " is-right" : ""}`}
        key={serial}
        aria-hidden="true"
      >
        {serial}
      </div>
      <div className="sonnet-meta">
        <span>
          STANZA {serial} / {String(total).padStart(2, "0")}
        </span>
        <span>{track.artists.join(" / ")}</span>
      </div>
      <div className="sonnet-stage">
        {activeLine ? (
          <div className="sonnet-sheet" key={activeLine.index}>
            <span className="sonnet-rule" aria-hidden="true" />
            <StageWords line={activeLine} getTime={getTime} className="sonnet-words" />
          </div>
        ) : (
          <p className="stage-theme-idle is-ivory">♪ 静候下一行诗</p>
        )}
      </div>
      <div className="sonnet-sign" aria-hidden="true">
        <span>{track.title}</span>
        <i />
      </div>
    </div>
  );
}

export default memo(SonnetTheme);
