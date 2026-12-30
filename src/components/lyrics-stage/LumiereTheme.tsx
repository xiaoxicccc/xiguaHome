import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { MusicTrack } from "../../api/types";
import type { StageLine } from "../../lib/lyricsStage";
import { LumierePixiRuntime } from "../../folia/components/visualizer/lumiere/createLumierePixiRuntime";
import { compileLumiereProgram } from "../../folia/components/visualizer/lumiere/lumiereProgram";
import { DEFAULT_LUMIERE_TUNING, type Theme } from "../../folia/types";
import { normalizeLumiereTuning } from "../../folia/utils/lumiereTuning";
import { toFoliaLines, trackSeed } from "./foliaBridge";

interface LumiereThemeProps {
  track: MusicTrack;
  lines: StageLine[];
  duration: number;
  playing: boolean;
  getTime: () => number;
  /** 暂停时拖动进度条后自增，用来触发一次补画 */
  seekVersion: number;
}

/** 绘光（Lumiere）主题：移植自 Folia（AGPL-3.0），体积光、烟雾与浮尘里的刻字歌词 */
const LUMIERE_THEME: Theme = {
  name: "绘光",
  backgroundColor: "#0a0907",
  primaryColor: "#f7f3e1",
  secondaryColor: "#c8c09e",
  accentColor: "#fff6d6",
  fontStyle: "serif",
  fontWeight: 800,
  animationIntensity: "normal",
};

// 全屏舞台下沿用原版默认参数会过曝：压低光强与辉光、保留暖金基调（降低主题色占比，少掺白光）
const LUMIERE_TUNING = normalizeLumiereTuning({
  ...DEFAULT_LUMIERE_TUNING,
  lightIntensity: 0.8,
  bloom: 0.7,
  textBloom: 0.85,
  fogDensity: 0.9,
  themeColorMix: 0.2,
});

// 本站播放器暂不提供频谱分析，运行时按安静帧处理
const SILENT_VALUE = { get: () => 0 };
const SILENT_AUDIO = {
  audioPower: SILENT_VALUE,
  audioBands: {
    bass: SILENT_VALUE,
    lowMid: SILENT_VALUE,
    mid: SILENT_VALUE,
    vocal: SILENT_VALUE,
    treble: SILENT_VALUE,
  },
};

function LumiereTheme({ track, lines, duration, playing, getTime, seekVersion }: LumiereThemeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<LumierePixiRuntime | null>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const [failed, setFailed] = useState(false);

  const seed = trackSeed(track);
  const program = useMemo(
    () =>
      compileLumiereProgram(
        toFoliaLines(lines),
        seed,
        {},
        {
          duration: duration > 0 ? duration : undefined,
          seamless: LUMIERE_TUNING.seamlessTransitions,
        },
      ),
    [lines, seed, duration],
  );

  const song = useMemo(() => ({ seed, program, theme: LUMIERE_THEME }), [seed, program]);
  const songRef = useRef(song);
  songRef.current = song;

  // 创建运行时：只建一次，换歌或时长晚到通过 swapSong 就地交接
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    let runtime: LumierePixiRuntime | null = null;

    LumierePixiRuntime.create({
      host,
      song: songRef.current,
      tuning: LUMIERE_TUNING,
      currentTime: { get: getTime },
      ...SILENT_AUDIO,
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
        console.error("绘光运行时初始化失败", error);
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
    <div className="lumiere-stage" ref={hostRef} aria-label="绘光歌词画布">
      {failed ? <p className="lumiere-stage-fallback">当前浏览器无法启动绘光画面</p> : null}
    </div>
  );
}

export default memo(LumiereTheme);
