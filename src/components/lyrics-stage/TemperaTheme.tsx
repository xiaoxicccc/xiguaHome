import { memo } from "react";
import StageWords from "./StageWords";
import type { StageThemeProps } from "./types";

/** 凝彩：奶油纸底上缓慢重组的巨大色块，歌词用差值混合压出反色 */
function TemperaTheme({ track, activeLine, getTime }: StageThemeProps) {
  // 每句歌词切换一次色块构图，CSS 负责平滑过渡
  const layout = activeLine ? activeLine.index % 4 : 0;

  return (
    <div className="stage-theme tempera-theme">
      <div className="tempera-blocks" data-layout={layout} aria-hidden="true">
        <i className="tempera-block is-a" />
        <i className="tempera-block is-b" />
        <i className="tempera-block is-c" />
        <i className="tempera-block is-d" />
        <i className="tempera-block is-e" />
      </div>
      <div className="tempera-halftone" aria-hidden="true" />
      <div className="tempera-lyrics">
        {activeLine ? (
          <div className="tempera-line" key={activeLine.index}>
            <StageWords line={activeLine} getTime={getTime} className="tempera-words" />
          </div>
        ) : (
          <p className="stage-theme-idle is-ink">♪ 色块正在换一幅构图…</p>
        )}
      </div>
      <div className="tempera-stamp" aria-hidden="true">
        <span>{track.artists.join(" / ")}</span>
        <strong>{track.title}</strong>
      </div>
    </div>
  );
}

export default memo(TemperaTheme);
