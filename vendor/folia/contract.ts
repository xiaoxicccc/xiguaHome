import type { StageLine, StageThemeKey } from "../../src/lib/lyricsStage";
import type { MusicTrack } from "../../src/api/types";

export interface StageInput {
  mode: StageThemeKey;
  track: MusicTrack;
  lines: StageLine[];
  playing: boolean;
  duration: number;
  preview: boolean;
  audio: HTMLAudioElement | null;
  getTime: () => number;
  onSeek: (time: number) => void;
}

declare global {
  interface Window {
    xiguaFolia?: { render(input: StageInput): void };
  }
}
