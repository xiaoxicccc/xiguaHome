import { useLayoutEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { motionValue } from "framer-motion";
import "./upstream/src/index.css";
import VisualizerRenderer from "./upstream/src/components/visualizer/VisualizerRenderer";
import { VIS_PLAYGROUND_PREVIEW_COVER_URL } from "./upstream/src/components/visualizer/PreviewPlaceholder";
import { useVisPlaygroundPreviewPlayback } from "./upstream/src/components/visualizer/preview/useVisPlaygroundPreviewPlayback";
import { DEFAULT_THEME } from "./upstream/src/services/baseThemes";
import {
  audioBands,
  audioPower,
  currentTime,
  lyricCurrentTime,
} from "./upstream/src/stores/motionSignals";
import { prepareLines } from "./lines";
import { findLatestActiveLineIndex } from "./upstream/src/utils/appPlaybackHelpers";
import type { StageInput } from "./contract";
import { observeAudio } from "./audio";

const host = document.getElementById("root")!;
const previewClock = motionValue(0);

function Stage({
  mode,
  track,
  lines,
  playing,
  duration,
  getTime,
  onSeek,
  preview,
  audio,
}: StageInput) {
  const annotated = useMemo(() => prepareLines(lines, duration), [lines, duration]);
  const [index, setIndex] = useState(() => findLatestActiveLineIndex(annotated, getTime()));

  // The host owns play, pause and seeking. Only the preview spectrum uses Folia's demo clock.
  useVisPlaygroundPreviewPlayback({
    ...audioBands,
    audioPower,
    currentTime: previewClock,
    visualizerMode: mode,
    loopDuration: duration || 1,
    playbackKey: track.uid,
    isPaused: !preview || !playing,
  });
  useLayoutEffect(() => {
    if (!preview) return observeAudio(audio, playing);
  }, [preview, audio, track.uid, playing]);
  useLayoutEffect(() => {
    let frame = 0;
    let last = -2;
    const advance = () => {
      const time = getTime();
      currentTime.set(time);
      lyricCurrentTime.set(time);
      const next = findLatestActiveLineIndex(annotated, time);
      if (next !== last) {
        last = next;
        setIndex(next);
      }
      frame = requestAnimationFrame(advance);
    };
    advance();
    return () => cancelAnimationFrame(frame);
  }, [annotated, getTime]);

  return (
    <VisualizerRenderer
      mode={mode}
      animateStyleSwitch
      lines={annotated}
      currentLineIndex={index}
      currentTime={lyricCurrentTime}
      duration={duration}
      paused={!playing}
      onLyricLineSeek={onSeek}
      audioPower={audioPower}
      audioPowerMax={preview ? 1 : 255}
      audioBands={audioBands}
      theme={DEFAULT_THEME}
      showText
      songTitle={track.title}
      songArtist={track.artists.join(" / ")}
      songAlbum={track.album}
      seed={track.uid}
      coverUrl={preview ? VIS_PLAYGROUND_PREVIEW_COVER_URL : track.cover || null}
    />
  );
}

const root = createRoot(host, {
  onUncaughtError(error) {
    console.error(error);
    host.textContent = "Folia 渲染失败，请重新打开歌词舞台";
    host.dataset.error = "true";
  },
});
window.xiguaFolia = {
  render(input) {
    host.dataset.mode = input.mode;
    root.render(<Stage {...input} />);
  },
};
window.addEventListener("pagehide", () => root.unmount(), { once: true });
