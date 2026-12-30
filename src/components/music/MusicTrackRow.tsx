import type { MusicTrack } from "../../api/types";
import { formatMusicTime } from "../../lib/music";
import { CheckIcon, HeartIcon, PauseIcon, PlayIcon, PlaylistAddIcon } from "./icons";
import MusicCover from "./MusicCover";

interface MusicTrackRowProps {
  index: number;
  track: MusicTrack;
  active: boolean;
  playing: boolean;
  favorite?: boolean;
  inPlaylist?: boolean;
  onPlay: (track: MusicTrack) => void;
  onToggleFavorite?: (track: MusicTrack) => void;
  onTogglePlaylist?: (track: MusicTrack) => void;
}

export default function MusicTrackRow({
  index,
  track,
  active,
  playing,
  favorite = false,
  inPlaylist = false,
  onPlay,
  onToggleFavorite,
  onTogglePlaylist,
}: MusicTrackRowProps) {
  const subtitle = [track.artists.join(" / "), track.album].filter(Boolean).join(" · ");

  return (
    <div className={`music-track${active ? " is-active" : ""}`}>
      <button
        type="button"
        className="music-track-body"
        onClick={() => onPlay(track)}
        aria-label={`播放 ${track.title}`}
      >
        <span className="music-track-index">{String(index + 1).padStart(2, "0")}</span>
        <MusicCover src={track.cover} alt={track.title} className="music-track-cover" />
        <span className="music-track-main">
          <span className="music-track-title">{track.title}</span>
          <span className="music-track-sub">{subtitle}</span>
        </span>
        <span className="music-track-tags">
          {track.qualities.map((quality) => (
            <em key={quality}>{quality}</em>
          ))}
        </span>
        <span className="music-track-duration">
          {track.duration ? formatMusicTime(track.duration) : "—"}
        </span>
        <span className="music-track-play" aria-hidden="true">
          {playing ? <PauseIcon /> : <PlayIcon />}
        </span>
      </button>

      <span className="music-track-actions">
        {onToggleFavorite ? (
          <button
            type="button"
            className={`music-track-action is-favorite${favorite ? " is-active" : ""}`}
            onClick={() => onToggleFavorite(track)}
            aria-label={favorite ? `取消收藏 ${track.title}` : `收藏 ${track.title}`}
            aria-pressed={favorite}
            title={favorite ? "取消收藏" : "收藏到我的最爱"}
          >
            <HeartIcon filled={favorite} />
          </button>
        ) : null}
        {onTogglePlaylist ? (
          <button
            type="button"
            className={`music-track-action is-playlist${inPlaylist ? " is-added" : ""}`}
            onClick={() => onTogglePlaylist(track)}
            aria-label={inPlaylist ? `从播放列表移除 ${track.title}` : `添加 ${track.title} 到播放列表`}
            aria-pressed={inPlaylist}
            title={inPlaylist ? "已在播放列表，点击移除" : "添加到播放列表"}
          >
            {inPlaylist ? <CheckIcon /> : <PlaylistAddIcon />}
          </button>
        ) : null}
      </span>
    </div>
  );
}
