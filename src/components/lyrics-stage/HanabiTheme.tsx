import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { MusicTrack } from "../../api/types";
import type { StageLine } from "../../lib/lyricsStage";
import { HanabiPixiRuntime } from "../../folia/components/visualizer/hanabi/createHanabiPixiRuntime";
import { compileHanabiProgram } from "../../folia/components/visualizer/hanabi/hanabiProgram";
import { normalizeHanabiTuning } from "../../folia/components/visualizer/hanabi/hanabiTuning";
import type { Theme } from "../../folia/types";
import { toFoliaLines, trackSeed } from "./foliaBridge";

interface HanabiThemeProps {
  track: MusicTrack;
  lines: StageLine[];
  duration: number;
  playing: boolean;
  getTime: () => number;
  /** 暂停时拖动进度条后自增，用来触发一次补画 */
  seekVersion: number;
}

/** 花火（Hanabi）主题：移植自 Folia（AGPL-3.0），用 Pixi.js 运行时绘制拼贴字块、烟花与贴纸 */
const HANABI_THEME: Theme = {
  name: "花火",
  backgroundColor: "#0b0d24",
  primaryColor: "#ffd84d",
  secondaryColor: "#5ad7ff",
  accentColor: "#ff4fa3",
  fontStyle: "sans",
  fontWeight: 800,
  animationIntensity: "normal",
};

const HANABI_TUNING = normalizeHanabiTuning({
  colorMode: "theme",
  renderQuality: "balanced",
});

function HanabiTheme({
  track,
  lines,
  duration,
  playing,
  getTime,
  seekVersion,
}: HanabiThemeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<HanabiPixiRuntime | null>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const [failed, setFailed] = useState(false);

  const seed = trackSeed(track);

  const program = useMemo(() => {
    const totalDuration = duration > 0 ? duration : undefined;
    return compileHanabiProgram(toFoliaLines(lines), seed, {}, { duration: totalDuration });
  }, [lines, seed, duration]);

  const song = useMemo(
    () => ({ seed, program, theme: HANABI_THEME }),
    [seed, program],
  );
  const songRef = useRef(song);
  songRef.current = song;

  // 创建运行时：只建一次，换歌或时长晚到通过 swapSong 就地交接
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    let runtime: HanabiPixiRuntime | null = null;

    HanabiPixiRuntime.create({
      host,
      song: songRef.current,
      tuning: HANABI_TUNING,
      currentTime: { get: getTime },
      staticMode: false,
      showText: true,
      paused: !playingRef.current,
      metadata: {
        title: track.title,
        artist: track.artists.join(" / "),
        album: track.album,
      },
      renderScale: 1,
      antialias: false,
      signal: controller.signal,
    })
      .then((instance) => {
        if (controller.signal.aborted) {
          instance.destroy();
          return;
        }
        runtime = instance;
        runtimeRef.current = instance;
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("花火运行时初始化失败", error);
        setFailed(true);
      });

    return () => {
      controller.abort();
      runtime?.destroy();
      if (runtimeRef.current === runtime) runtimeRef.current = null;
    };
  }, [getTime, track]);

  // 歌词或时长更新时把新节目推给运行时
  useEffect(() => {
    runtimeRef.current?.swapSong(song);
  }, [song]);

  useEffect(() => {
    runtimeRef.current?.setPaused(!playing);
  }, [playing]);

  // 暂停状态下拖进度条时补画一帧
  useEffect(() => {
    if (playing || seekVersion === 0) return;
    runtimeRef.current?.renderOnce();
  }, [playing, seekVersion]);

  return (
    <div className="hanabi-stage" ref={hostRef} aria-label="花火歌词画布">
      {failed ? <p className="hanabi-stage-fallback">当前浏览器无法启动花火画面</p> : null}
    </div>
  );
}

export default memo(HanabiTheme);
