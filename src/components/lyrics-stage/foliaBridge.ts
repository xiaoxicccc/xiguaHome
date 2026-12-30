import type { MusicTrack } from "../../api/types";
import type { StageLine } from "../../lib/lyricsStage";
import type { Line } from "../../folia/types";

/** 用曲目标题、歌手与 uid 拼出 Folia 的曲目种子，同一首歌永远得到同一套画面 */
export const trackSeed = (track: MusicTrack) => `${track.title}|${track.artists.join("/")}|${track.uid}`;

/** 舞台歌词行转换为 Folia 可视化运行时所需的行结构 */
export const toFoliaLines = (lines: StageLine[]): Line[] =>
  lines.map((line, index) => ({
    words: line.words.map((word) => ({
      text: word.text,
      startTime: word.startTime,
      endTime: word.endTime,
    })),
    startTime: line.startTime,
    endTime: line.endTime,
    fullText: line.fullText,
    translation: line.translation || undefined,
    id: `line-${index}`,
  }));
