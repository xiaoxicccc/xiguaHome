import {
  buildTimedWords,
  estimateLrcLineEndTime,
} from "./upstream/src/utils/lyrics/estimatedLineTiming";
import { finalizeParsedLyricLines } from "./upstream/src/utils/lyrics/parserCore";
import type { StageInput } from "./contract";

// Same ordinary LRC path as Folia's parserCore. Enhanced LRC keeps the player's word marks.
export function prepareLines(source: StageInput["lines"], duration: number) {
  return finalizeParsedLyricLines(
    source.map((line, i) => {
      if (line.words.length) return line;
      const { fullText, startTime } = line;
      const end = estimateLrcLineEndTime(fullText, startTime, source[i + 1]?.startTime);
      const endTime = duration > startTime ? Math.min(end, duration) : end;
      return {
        ...line,
        endTime,
        estimatedWordTiming: true,
        words: buildTimedWords(fullText, startTime, endTime),
      };
    }),
  );
}
