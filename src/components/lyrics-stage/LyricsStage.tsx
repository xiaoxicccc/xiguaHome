import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { MusicTrack } from "../../api/types";
import { formatMusicTime } from "../../lib/music";
import { STAGE_THEMES, type StageLine, type StageThemeKey } from "../../lib/lyricsStage";
import type { MusicLibraryApi } from "../../hooks/useMusicLibrary";
import { PauseIcon, PlayIcon, PlaylistIcon } from "../music/icons";
import VolumePopover from "../music/VolumePopover";
import StagePlaylistPanel from "./StagePlaylistPanel";
import FoliaFrame from "./FoliaFrame";
import { BackIcon, CloseIcon, StageThemeIcon, StyleIcon } from "./stageIcons";
import "../../styles/lyrics-stage.css";

interface LyricsStageProps {
  preview?: boolean;
  audio?: HTMLAudioElement | null;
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
  preview = false,
  audio = null,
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
  const [themeKey, setThemeKey] = useState<StageThemeKey>(() => {
    if (document.documentElement.dataset.motion === "false") return "still";
    try {
      const saved = localStorage.getItem("xigua:lyrics-style");
      const match = STAGE_THEMES.find((item) => item.key === saved);
      if (match && !preview) return match.key;
    } catch {
      /* 禁用存储时仍可切换 */
    }
    return preview ? "partita" : "classic";
  });
  function selectStyle(key: StageThemeKey) {
    setThemeKey(key);
    setPickerOpen(false);
    if (!preview) {
      try {
        localStorage.setItem("xigua:lyrics-style", key);
      } catch {
        /* 无存储权限 */
      }
    }
  }
  const [pickerOpen, setPickerOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [time, setTime] = useState(getTime);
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
      if (playlistPanelRef.current?.contains(target) || playlistButtonRef.current?.contains(target))
        return;
      setPlaylistOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [playlistOpen]);

  const currentTheme = STAGE_THEMES.find((item) => item.key === themeKey) ?? STAGE_THEMES[0];
  const progressPercent = duration ? Math.min(100, (Math.min(time, duration) / duration) * 100) : 0;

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
      <main className="lyrics-stage-main">
        {lines.length ? (
          <FoliaFrame
            mode={themeKey}
            preview={preview}
            track={track}
            lines={lines}
            duration={duration}
            playing={playing}
            getTime={getTime}
            audio={audio}
            onSeek={onSeek}
            onDismissPanels={() => {
              setPickerOpen(false);
              setPlaylistOpen(false);
            }}
            onEscape={() => {
              if (pickerOpen) setPickerOpen(false);
              else if (playlistOpen) setPlaylistOpen(false);
              else onClose();
            }}
          />
        ) : (
          <span>暂无同步歌词</span>
        )}
      </main>

      {/* 顶部：返回按钮与风格选择器 */}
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
        <div className="stage-style-control">
          <button
            type="button"
            className="stage-cycle"
            aria-label="上一种风格"
            onClick={() =>
              selectStyle(
                STAGE_THEMES[
                  (STAGE_THEMES.indexOf(currentTheme) + STAGE_THEMES.length - 1) %
                    STAGE_THEMES.length
                ].key,
              )
            }
          >
            ‹
          </button>
          <button
            ref={styleButtonRef}
            className="stage-style-name"
            type="button"
            aria-label="选择可视化风格"
            aria-expanded={pickerOpen}
            onClick={() => {
              setPickerOpen(!pickerOpen);
              setPlaylistOpen(false);
            }}
          >
            <StyleIcon />
            {currentTheme.name}
          </button>
          <button
            type="button"
            className="stage-cycle"
            aria-label="下一种风格"
            onClick={() =>
              selectStyle(
                STAGE_THEMES[(STAGE_THEMES.indexOf(currentTheme) + 1) % STAGE_THEMES.length].key,
              )
            }
          >
            ›
          </button>
        </div>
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
                onChange={(event) => onSeek(Number(event.target.value))}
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
            {!preview && (
              <VolumePopover
                volume={volume}
                onVolumeChange={onVolumeChange}
                onToggleMute={onToggleMute}
                buttonClassName="stage-dock-btn"
              />
            )}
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
                  data-mode={item.key}
                  type="button"
                  className={`stage-picker-item${active ? " is-current" : ""}`}
                  aria-pressed={active}
                  onClick={() => {
                    selectStyle(item.key);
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
            原版渲染器{" "}
            <a href="https://github.com/chthollyphile/folia-major" target="_blank" rel="noreferrer">
              Folia
            </a>{" "}
            · AGPL-3.0 ·{" "}
            <a
              href={`${import.meta.env.BASE_URL}folia-stage/source.zip`}
              download="folia-stage.zip"
            >
              下载源码
            </a>
          </p>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
