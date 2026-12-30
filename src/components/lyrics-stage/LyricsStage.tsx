import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import type { MusicTrack } from "../../api/types";
import { formatMusicTime } from "../../lib/music";
import { STAGE_THEMES, type StageLine, type StageThemeKey } from "../../lib/lyricsStage";
import type { MusicLibraryApi } from "../../hooks/useMusicLibrary";
import { PauseIcon, PlayIcon, PlaylistIcon } from "../music/icons";
import VolumePopover from "../music/VolumePopover";
import StagePlaylistPanel from "./StagePlaylistPanel";
import ClassicTheme from "./ClassicTheme";
import StillTheme from "./StillTheme";
import TiltTheme from "./TiltTheme";
import TuneTheme from "./TuneTheme";
import SonnetTheme from "./SonnetTheme";
import TemperaTheme from "./TemperaTheme";
import MachiTheme from "./MachiTheme";
import NebbiaTheme from "./NebbiaTheme";
import { BackIcon, CloseIcon, StageThemeIcon, StyleIcon } from "./stageIcons";
import "../../styles/lyrics-stage.css";
import "../../styles/lyrics-themes.css";

// 花火、绘光主题体积较大（Pixi.js + 渲染引擎），首屏不加载，切到该主题时再按需拉取
const HanabiTheme = lazy(() => import("./HanabiTheme"));
const LumiereTheme = lazy(() => import("./LumiereTheme"));

// 早期移植的三套经典主题：保留居中排版的旧舞台样式
const LEGACY_THEMES = new Set<StageThemeKey>(["classic", "tilt", "still"]);

interface LyricsStageProps {
  track: MusicTrack;
  lines: StageLine[];
  playing: boolean;
  duration: number;
  volume: number;
  getTime: () => number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onClose: () => void;
  /** 收藏与歌单数据：提供后在舞台内展示播放列表并可直接切歌 */
  library?: MusicLibraryApi;
  onSelectTrack?: (track: MusicTrack) => void;
}

/** 全屏沉浸歌词舞台：可视化主题 + 底部灵动岛控制台（默认收起为小胶囊，鼠标移入展开） */
export default function LyricsStage({
  track,
  lines,
  playing,
  duration,
  volume,
  getTime,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onClose,
  library,
  onSelectTrack,
}: LyricsStageProps) {
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const styleButtonRef = useRef<HTMLButtonElement>(null);
  const playlistPanelRef = useRef<HTMLDivElement>(null);
  const playlistButtonRef = useRef<HTMLButtonElement>(null);
  const hoverCollapseTimerRef = useRef<number | undefined>(undefined);
  const [hoverCapable] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches,
  );
  const [dockHovered, setDockHovered] = useState(false);
  const [themeKey, setThemeKey] = useState<StageThemeKey>("hanabi");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [seekVersion, setSeekVersion] = useState(0);
  const [time, setTime] = useState(getTime);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === "undefined" ? 1200 : window.innerWidth,
  );

  // 独立 RAF 时钟：React 状态约 30fps 更新即可，主题画布自己按帧读取 getTime
  useEffect(() => {
    let frame = 0;
    let lastPaint = 0;
    const tick = (now: number) => {
      if (now - lastPaint >= 33) {
        lastPaint = now;
        setTime(getTime());
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [getTime]);

  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => () => window.clearTimeout(hoverCollapseTimerRef.current), []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    backButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Esc：优先关闭风格选择器与播放列表面板，否则退出舞台
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pickerOpen) setPickerOpen(false);
      else if (playlistOpen) setPlaylistOpen(false);
      else onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, pickerOpen, playlistOpen]);

  // 风格选择器展开时，点击弹层和触发按钮以外的区域自动关闭
  useEffect(() => {
    if (!pickerOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (pickerRef.current?.contains(target) || styleButtonRef.current?.contains(target)) return;
      setPickerOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [pickerOpen]);

  // 舞台播放列表面板：点击面板与触发按钮以外区域自动收起
  useEffect(() => {
    if (!playlistOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (playlistPanelRef.current?.contains(target) || playlistButtonRef.current?.contains(target)) return;
      setPlaylistOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [playlistOpen]);

  let activeIndex = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].startTime - 0.15 <= time) activeIndex = index;
    else break;
  }
  if (activeIndex >= 0 && time > lines[activeIndex].endTime + 0.45) activeIndex = -1;
  const activeLine = activeIndex >= 0 ? lines[activeIndex] : null;

  const handleSeek = useCallback(
    (value: number) => {
      onSeek(value);
      setSeekVersion((version) => version + 1);
    },
    [onSeek],
  );

  const currentTheme = STAGE_THEMES.find((item) => item.key === themeKey) ?? STAGE_THEMES[0];
  const isLegacy = LEGACY_THEMES.has(themeKey);
  const progressPercent = duration ? Math.min(100, (Math.min(time, duration) / duration) * 100) : 0;
  const backgroundStyle = track.cover
    ? { backgroundImage: `url(${JSON.stringify(track.cover)})` }
    : undefined;

  const renderLegacyScene = () => {
    if (!activeLine) {
      return (
        <div className="folia-idle">
          <span className="folia-idle-note" aria-hidden="true">
            ♪
          </span>
          <span>等待下一句歌词</span>
        </div>
      );
    }
    if (themeKey === "classic") {
      return (
        <ClassicTheme
          key={activeLine.index}
          activeLine={activeLine}
          time={time}
          theme={currentTheme.theme}
          viewportWidth={viewportWidth}
        />
      );
    }
    if (themeKey === "tilt") {
      return (
        <TiltTheme
          key={activeLine.index}
          activeLine={activeLine}
          time={time}
          theme={currentTheme.theme}
          viewportWidth={viewportWidth}
        />
      );
    }
    return (
      <StillTheme
        lines={lines}
        activeLine={activeLine}
        theme={currentTheme.theme}
        onSeek={onSeek}
      />
    );
  };

  const renderFullScene = () => {
    switch (themeKey) {
      case "hanabi":
        return (
          <Suspense
            fallback={
              <div className="folia-idle">
                <span className="folia-idle-note" aria-hidden="true">
                  ♪
                </span>
                <span>正在点亮花火</span>
              </div>
            }
          >
            <HanabiTheme
              track={track}
              lines={lines}
              duration={duration}
              playing={playing}
              getTime={getTime}
              seekVersion={seekVersion}
            />
          </Suspense>
        );
      case "tune":
        return <TuneTheme track={track} lines={lines} activeLine={activeLine} getTime={getTime} />;
      case "sonnet":
        return (
          <SonnetTheme track={track} lines={lines} activeLine={activeLine} getTime={getTime} />
        );
      case "tempera":
        return (
          <TemperaTheme track={track} lines={lines} activeLine={activeLine} getTime={getTime} />
        );
      case "lumiere":
        return (
          <Suspense
            fallback={
              <div className="folia-idle">
                <span className="folia-idle-note" aria-hidden="true">
                  ♪
                </span>
                <span>正在点亮绘光</span>
              </div>
            }
          >
            <LumiereTheme
              track={track}
              lines={lines}
              duration={duration}
              playing={playing}
              getTime={getTime}
              seekVersion={seekVersion}
            />
          </Suspense>
        );
      case "machi":
        return <MachiTheme track={track} lines={lines} activeLine={activeLine} getTime={getTime} />;
      default:
        return (
          <NebbiaTheme track={track} lines={lines} activeLine={activeLine} getTime={getTime} />
        );
    }
  };

  // 支持悬停的设备默认收起成小胶囊，移入或打开风格弹层时展开；触屏设备保持展开
  const dockExpanded = !hoverCapable || dockHovered || pickerOpen || playlistOpen;

  const expandDock = () => {
    window.clearTimeout(hoverCollapseTimerRef.current);
    setDockHovered(true);
  };

  const scheduleDockCollapse = () => {
    window.clearTimeout(hoverCollapseTimerRef.current);
    hoverCollapseTimerRef.current = window.setTimeout(() => setDockHovered(false), 260);
  };

  return createPortal(
    <div
      className={`lyrics-stage is-${themeKey}`}
      style={{ "--stage-accent": currentTheme.accent } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`${track.title} 沉浸歌词`}
    >
      {isLegacy ? (
        <>
          <div
            className={`lyrics-stage-bg${track.cover ? "" : " is-plain"}`}
            style={backgroundStyle}
            aria-hidden="true"
          />
          <div className="lyrics-stage-veil" aria-hidden="true" />
        </>
      ) : null}

      <main className={`lyrics-stage-main${isLegacy ? "" : " is-full"}`}>
        {isLegacy ? (
          <div className="folia-stage-scene">{renderLegacyScene()}</div>
        ) : (
          <div className="stage-theme-shell" key={themeKey}>
            {renderFullScene()}
          </div>
        )}

        {activeLine?.translation && themeKey !== "still" ? (
          <p
            key={`translation-${activeLine.index}`}
            className={`folia-translation${isLegacy ? "" : " is-floating"}`}
          >
            {activeLine.translation}
          </p>
        ) : null}
      </main>

      {/* 顶部：仅保留返回舞台按钮 */}
      <header className="stage-chrome">
        <button
          ref={backButtonRef}
          type="button"
          className="stage-back"
          onClick={onClose}
          aria-label="退出沉浸歌词"
        >
          <BackIcon />
        </button>
      </header>

      {/* 底部灵动岛：默认只显示小胶囊，鼠标移入展开完整播放控制 */}
      <footer
        className={`stage-dock${dockExpanded ? " is-expanded" : " is-collapsed"}`}
        onMouseEnter={hoverCapable ? expandDock : undefined}
        onMouseLeave={hoverCapable ? scheduleDockCollapse : undefined}
      >
        {hoverCapable ? (
          <button
            type="button"
            className="stage-dock-capsule"
            onClick={expandDock}
            aria-label="展开播放控制"
          >
            <span className="stage-dock-capsule-dot" aria-hidden="true" />
            <span className="stage-dock-capsule-bar" aria-hidden="true">
              <i style={{ width: `${progressPercent}%` }} />
            </span>
          </button>
        ) : null}

        <div className="stage-dock-content">
          <button
            type="button"
            className="stage-dock-play"
            onClick={onTogglePlay}
            aria-label={playing ? "暂停" : "播放"}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>

          <div className="stage-dock-track">
            <div className="stage-dock-title">
              <strong title={track.title}>{track.title}</strong>
              <span title={track.artists.join(" / ")}>{track.artists.join(" / ")}</span>
            </div>
            <div className="stage-dock-progress">
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={duration ? Math.min(time, duration) : 0}
                onChange={(event) => handleSeek(Number(event.target.value))}
                disabled={!duration}
                aria-label="播放进度"
                style={{ "--stage-progress": `${progressPercent}%` } as CSSProperties}
              />
              <div className="stage-dock-time">
                <span>{formatMusicTime(time)}</span>
                <span>{duration ? formatMusicTime(duration) : "--:--"}</span>
              </div>
            </div>
          </div>

          <div className="stage-dock-actions">
            <VolumePopover
              volume={volume}
              onVolumeChange={onVolumeChange}
              onToggleMute={onToggleMute}
              buttonClassName="stage-dock-btn"
            />
            {library ? (
              <button
                ref={playlistButtonRef}
                type="button"
                className={`stage-dock-btn${playlistOpen ? " is-active" : ""}`}
                onClick={() => {
                  setPlaylistOpen((open) => !open);
                  setPickerOpen(false);
                }}
                aria-label="打开播放列表"
                aria-expanded={playlistOpen}
                title="播放列表"
              >
                <PlaylistIcon />
              </button>
            ) : null}
            <button
              ref={styleButtonRef}
              type="button"
              className={`stage-dock-btn${pickerOpen ? " is-active" : ""}`}
              onClick={() => {
                setPickerOpen((open) => !open);
                setPlaylistOpen(false);
              }}
              aria-label="选择可视化风格"
              aria-expanded={pickerOpen}
              title="选择可视化"
            >
              <StyleIcon />
            </button>
          </div>
        </div>
      </footer>

      {/* 舞台播放列表面板：与音乐页共用收藏/歌单数据，点歌曲直接切歌 */}
      {playlistOpen && library ? (
        <div ref={playlistPanelRef}>
          <StagePlaylistPanel
            library={library}
            currentUid={track.uid}
            onSelect={(next) => onSelectTrack?.(next)}
            onClose={() => setPlaylistOpen(false)}
          />
        </div>
      ) : null}

      {/* 风格选择弹层：仅从灵动岛图标打开，选中即切换并自动关闭 */}
      {pickerOpen ? (
        <div ref={pickerRef} className="stage-picker" role="dialog" aria-label="选择可视化">
          <header className="stage-picker-head">
            <div className="stage-picker-title">
              <StyleIcon />
              <strong>选择可视化</strong>
            </div>
            <button
              type="button"
              className="stage-picker-close"
              onClick={() => setPickerOpen(false)}
              aria-label="关闭风格选择"
            >
              <CloseIcon />
            </button>
          </header>
          <div className="stage-picker-list">
            {STAGE_THEMES.map((item) => {
              const active = item.key === themeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`stage-picker-item${active ? " is-current" : ""}`}
                  aria-pressed={active}
                  onClick={() => {
                    setThemeKey(item.key);
                    setPickerOpen(false);
                  }}
                >
                  <span className="stage-picker-icon">
                    <StageThemeIcon theme={item.key} />
                  </span>
                  <span className="stage-picker-copy">
                    <strong>{item.name}</strong>
                    <small>{item.caption}</small>
                  </span>
                  <span className="stage-picker-hint">{active ? "当前" : "选择"}</span>
                </button>
              );
            })}
          </div>
          <p className="stage-picker-foot">
            部分风格移植自{" "}
            <a href="https://github.com/chthollyphile/folia-major" target="_blank" rel="noreferrer">
              Folia
            </a>{" "}
            · AGPL-3.0
          </p>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
