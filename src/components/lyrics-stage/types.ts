import type { MusicTrack } from "../../api/types";
import type { StageLine } from "../../lib/lyricsStage";

/** 全屏歌词主题的统一入参：舞台时间通过 getTime 按帧读取，避免 React 高频重渲染 */
export interface StageThemeProps {
  track: MusicTrack;
  lines: StageLine[];
  activeLine: StageLine | null;
  getTime: () => number;
}
