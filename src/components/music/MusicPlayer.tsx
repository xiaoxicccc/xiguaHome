import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { fetchMusicLyrics, musicStreamUrl } from "../../api/client";
import type { MusicSourceMeta, MusicTrack } from "../../api/types";
import type { MusicLibraryApi } from "../../hooks/useMusicLibrary";
import { parseLyrics, type ParsedLyrics } from "../../lib/lrc";
import { buildStageLines } from "../../lib/lyricsStage";
import { formatMusicTime } from "../../lib/music";
import LyricsPreview from "../lyrics-stage/LyricsPreview";
import LyricsStage from "../lyrics-stage/LyricsStage";
import {
  HeartIcon,
  NextIcon,
  NoteIcon,
  OrderLoopIcon,
  PauseIcon,
  PlayIcon,
  PlaylistIcon,
  PrevIcon,
  RepeatOneIcon,
  ShuffleIcon,
} from "./icons";
import MusicCover from "./MusicCover";
import VolumePopover from "./VolumePopover";

interface MusicPlayerProps {
  track: MusicTrack | null;
  source?: MusicSourceMeta;
  onPlayingChange?: (playing: boolean) => void;
  /** 收藏与歌单数据，传给沉浸歌词舞台展示播放列表 */
  library?: MusicLibraryApi;
  /** 舞台播放列表点歌：按歌单重新建立播放队列 */
  onSelectTrack?: (track: MusicTrack) => void;
  /** 当前播放队列（搜索结果或某个歌单/我的最爱），用于切歌与自动下一首 */
  queue?: MusicTrack[];
  /** 上一首/下一首/播完自动切歌时调用：只切歌不改动队列 */
  onQueueTrack?: (track: MusicTrack) => void;
  /** 播放列表面板开关（入口在底部播放器的列表图标） */
  playlistOpen?: boolean;
  onTogglePlaylist?: () => void;
}

type PlayMode = "order" | "shuffle" | "repeat-one";

const PLAY_MODE_LABEL: Record<PlayMode, string> = {
  order: "列表顺序播放",
  shuffle: "随机播放",
  "repeat-one": "单曲循环",
};

const EMPTY_LYRICS: ParsedLyrics = { synced: [], plain: [] };

const VOLUME_STORAGE_KEY = "haidou_music_volume";
const DEFAULT_VOLUME = 0.8;

/** 读取缓存的播放音量，坏数据回退到默认音量 */
const readStoredVolume = () => {
  const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
  if (raw === null) return DEFAULT_VOLUME;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : DEFAULT_VOLUME;
};

export default function MusicPlayer({
  track,
  source,
  onPlayingChange,
  library,
  onSelectTrack,
  queue,
  onQueueTrack,
  playlistOpen = false,
  onTogglePlaylist,
}: MusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const initialTrackRef = useRef(true);

  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [lyrics, setLyrics] = useState<ParsedLyrics>(EMPTY_LYRICS);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [stageOpen, setStageOpen] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>("order");
  const [volume, setVolume] = useState(readStoredVolume);
  const lastVolumeRef = useRef(volume > 0 ? volume : DEFAULT_VOLUME);

  const getCurrentTime = useCallback(() => audioRef.current?.currentTime ?? 0, []);
  const closeStage = useCallback(() => setStageOpen(false), []);

  // 切换歌曲时重置播放状态并拉取歌词；沉浸舞台内切歌时保持舞台打开
  useEffect(() => {
    setPlaying(false);
    setAudioError("");
    setLoadingAudio(Boolean(track));
    setCurrentTime(0);
    setDuration(track?.duration || 0);
    setLyrics(EMPTY_LYRICS);

    if (!track) return;

    const controller = new AbortController();
    fetchMusicLyrics(track, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setLyrics(parseLyrics(payload.lrc, payload.translated));
      })
      .catch(() => {
        // 歌词拉取失败时保持空歌词，仍可正常播放
      });

    return () => controller.abort();
  }, [track]);

  // 音频元素随歌曲切换重新加载并自动播放；首次进入恢复上次歌曲时保持暂停，等用户点播放
  useEffect(() => {
    const audio = audioRef.current;
    if (!track || !audio) {
      initialTrackRef.current = false;
      return;
    }
    audio.load();
    if (initialTrackRef.current) {
      initialTrackRef.current = false;
      setLoadingAudio(false);
      return;
    }
    audio.play().catch(() => {
      // 自动播放被浏览器拦截时保持暂停，用户点击播放即可
    });
  }, [track]);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  // 音量变化同步到音频元素并写入本地缓存，下次打开页面沿用上次音量
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
    localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
  }, [volume]);

  const changeVolume = (next: number) => {
    const clamped = Math.min(1, Math.max(0, next));
    if (clamped > 0) lastVolumeRef.current = clamped;
    setVolume(clamped);
  };

  const toggleMute = () => {
    if (volume > 0) {
      lastVolumeRef.current = volume;
      setVolume(0);
    } else {
      setVolume(lastVolumeRef.current || DEFAULT_VOLUME);
    }
  };

  const syncDuration = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !track) return;
    if (audio.paused) {
      if (audioError) {
        setAudioError("");
        audio.load();
      }
      audio.play().catch(() => setAudioError("音频加载失败，可能没有公开试听音源"));
    } else {
      audio.pause();
    }
  };

  const seek = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    if (!max) return;
    const next = Math.min(Math.max(value, 0), max);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const progressPercent = duration ? Math.min(100, (currentTime / duration) * 100) : 0;

  // 播放队列：确保当前歌曲一定在队列里，便于顺序/随机切歌
  const queueTracks = useMemo(() => {
    const list = queue ?? [];
    if (!track) return list;
    return list.some((item) => item.uid === track.uid) ? list : [track, ...list];
  }, [queue, track]);

  const cyclePlayMode = () => {
    setPlayMode((mode) =>
      mode === "order" ? "shuffle" : mode === "shuffle" ? "repeat-one" : "order",
    );
  };

  // 手动上一首/下一首，以及播完自动切歌：随机模式随机挑一首，其余按队列顺序循环
  const playNeighbor = (step: 1 | -1) => {
    if (queueTracks.length <= 1 || !onQueueTrack) return;
    if (playMode === "shuffle") {
      const currentIndex = queueTracks.findIndex((item) => item.uid === track?.uid);
      const candidates = queueTracks.filter((_, index) => index !== currentIndex);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) onQueueTrack(next);
      return;
    }
    const currentIndex = queueTracks.findIndex((item) => item.uid === track?.uid);
    const nextIndex = (Math.max(currentIndex, 0) + step + queueTracks.length) % queueTracks.length;
    const next = queueTracks[nextIndex];
    if (next) onQueueTrack(next);
  };

  const handleEnded = () => {
    const audio = audioRef.current;
    if (playMode === "repeat-one") {
      if (audio) {
        audio.currentTime = 0;
        audio.play().catch(() => setPlaying(false));
      }
      setCurrentTime(0);
      return;
    }
    if (queueTracks.length > 1 && onQueueTrack) {
      playNeighbor(1);
      return;
    }
    setPlaying(false);
    setCurrentTime(0);
    if (audio) audio.currentTime = 0;
  };

  const isFavoriteTrack = Boolean(
    track && library?.library.favorites.some((item) => item.uid === track.uid),
  );
  const stageDuration = duration || track?.duration || 0;
  const stageLines = useMemo(() => buildStageLines(lyrics, stageDuration), [lyrics, stageDuration]);

  return (
    <>
      <audio
        ref={audioRef}
        className="music-audio"
        src={track ? musicStreamUrl(track.uid) : undefined}
        preload="metadata"
        onLoadedMetadata={syncDuration}
        onDurationChange={syncDuration}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => {
          setPlaying(true);
          setLoadingAudio(false);
          setAudioError("");
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoadingAudio(true)}
        onPlaying={() => setLoadingAudio(false)}
        onCanPlay={() => setLoadingAudio(false)}
        onEnded={handleEnded}
        onError={() => {
          setPlaying(false);
          setLoadingAudio(false);
          setAudioError("这首暂时无法试听，可能没有公开试听音源");
        }}
      />

      <section
        className={`music-dock${track ? "" : " is-empty"}`}
        style={source ? ({ "--source-accent": source.accent } as CSSProperties) : undefined}
        aria-label="播放器"
      >
        {audioError || loadingAudio ? (
          <div className="music-dock-status" role={audioError ? "alert" : undefined}>
            {audioError ? (
              <span className="is-error">{audioError}</span>
            ) : (
              <span>正在加载音频…</span>
            )}
          </div>
        ) : null}

        {!track ? (
          <div className="music-dock-empty">
            <span className="music-dock-empty-icon">
              <NoteIcon />
            </span>
            <span>选一首歌开始试听</span>
            <button
              type="button"
              className="stage-preview-open"
              onClick={() => setPreviewOpen(true)}
            >
              预览沉浸歌词
            </button>
          </div>
        ) : (
          <>
            <div className="music-dock-progress">
              <input
                type="range"
                className="music-progress"
                min={0}
                max={duration || 0}
                step={0.1}
                value={duration ? Math.min(currentTime, duration) : 0}
                onChange={(event) => seek(Number(event.target.value))}
                disabled={!duration}
                aria-label="播放进度"
                style={{ "--music-progress": `${progressPercent}%` } as CSSProperties}
              />
            </div>

            <div className="music-dock-bar">
              <div className="music-dock-info">
                <MusicCover src={track.cover} alt={track.title} className="music-dock-cover" />
                <div className="music-dock-meta">
                  {source ? <span className="music-source-pill">{source.short}</span> : null}
                  <h2 title={track.title}>{track.title}</h2>
                  <p title={track.artists.join(" / ")}>{track.artists.join(" / ")}</p>
                </div>
                {library ? (
                  <button
                    type="button"
                    className={`music-dock-fav${isFavoriteTrack ? " is-active" : ""}`}
                    onClick={() => library.toggleFavorite(track)}
                    aria-label={isFavoriteTrack ? "取消收藏当前歌曲" : "收藏当前歌曲"}
                    aria-pressed={isFavoriteTrack}
                    title={isFavoriteTrack ? "取消收藏" : "收藏到我的最爱"}
                  >
                    <HeartIcon filled={isFavoriteTrack} />
                  </button>
                ) : null}
              </div>

              <div className="music-dock-controls">
                <div className="music-dock-transport">
                  <button
                    type="button"
                    className="music-dock-icon-btn is-mode"
                    onClick={cyclePlayMode}
                    aria-label={PLAY_MODE_LABEL[playMode]}
                    title={PLAY_MODE_LABEL[playMode]}
                  >
                    {playMode === "order" ? (
                      <OrderLoopIcon />
                    ) : playMode === "shuffle" ? (
                      <ShuffleIcon />
                    ) : (
                      <RepeatOneIcon />
                    )}
                  </button>
                  <button
                    type="button"
                    className="music-dock-icon-btn"
                    onClick={() => playNeighbor(-1)}
                    disabled={queueTracks.length <= 1}
                    aria-label="上一首"
                    title="上一首"
                  >
                    <PrevIcon />
                  </button>
                  <button
                    type="button"
                    className="music-play-btn"
                    onClick={togglePlay}
                    aria-label={playing ? "暂停" : "播放"}
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>
                  <button
                    type="button"
                    className="music-dock-icon-btn"
                    onClick={() => playNeighbor(1)}
                    disabled={queueTracks.length <= 1}
                    aria-label="下一首"
                    title="下一首"
                  >
                    <NextIcon />
                  </button>
                  <button
                    type="button"
                    className={`music-dock-icon-btn is-playlist${playlistOpen ? " is-active" : ""}`}
                    onClick={onTogglePlaylist}
                    aria-expanded={playlistOpen}
                    aria-label={playlistOpen ? "收起播放列表" : "打开播放列表"}
                    title={playlistOpen ? "收起播放列表" : "播放列表"}
                  >
                    <PlaylistIcon />
                  </button>
                </div>
              </div>

              <div className="music-dock-actions">
                <span className="music-dock-clock">
                  {formatMusicTime(currentTime)} / {duration ? formatMusicTime(duration) : "--:--"}
                </span>
                <VolumePopover
                  volume={volume}
                  onVolumeChange={changeVolume}
                  onToggleMute={toggleMute}
                  buttonClassName="music-volume-trigger"
                />
                <button
                  type="button"
                  className="music-stage-open"
                  onClick={() => setStageOpen(true)}
                  disabled={!lyrics.synced.length}
                  title={lyrics.synced.length ? "打开全屏沉浸歌词" : "这首歌暂无同步歌词"}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path
                      d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  沉浸歌词
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {previewOpen && !track && <LyricsPreview onClose={() => setPreviewOpen(false)} />}
      {stageOpen && track ? (
        <LyricsStage
          audio={audioRef.current}
          track={track}
          lines={stageLines}
          playing={playing}
          duration={stageDuration}
          volume={volume}
          getTime={getCurrentTime}
          onTogglePlay={togglePlay}
          onSeek={seek}
          onVolumeChange={changeVolume}
          onToggleMute={toggleMute}
          onClose={closeStage}
          library={library}
          onSelectTrack={onSelectTrack}
        />
      ) : null}
    </>
  );
}
