import { useMemo, type CSSProperties } from "react";
import type { MusicTrack } from "../../api/types";
import { MAIN_PLAYLIST_ID, type MusicLibraryApi } from "../../hooks/useMusicLibrary";
import { HeartIcon, PlayIcon, PlaylistIcon } from "./icons";
import MusicCover from "./MusicCover";
import MusicTrackRow from "./MusicTrackRow";

export const FAVORITES_COLLECTION_ID = "__favorites__";

interface MusicLibraryHomeProps {
  library: MusicLibraryApi;
  /** 左侧歌单栏选中的列表：我的最爱或某个播放列表/自建歌单 */
  selectedId: string;
  currentUid?: string;
  isPlaying: boolean;
  /** 点击歌单里的歌曲播放，并把当前列表作为播放队列 */
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
}

interface LibraryCollection {
  id: string;
  name: string;
  kind: "favorites" | "playlist" | "custom";
  tracks: MusicTrack[];
}

/** 未搜索时的主区域：展示当前选中歌单的头部与歌曲列表，布局参考网易云歌单页 */
export default function MusicLibraryHome({
  library,
  selectedId,
  currentUid,
  isPlaying,
  onPlayTrack,
}: MusicLibraryHomeProps) {
  const { favorites, playlists } = library.library;

  const favoriteUids = useMemo(() => new Set(favorites.map((track) => track.uid)), [favorites]);
  const mainPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === MAIN_PLAYLIST_ID),
    [playlists],
  );
  const playlistUids = useMemo(
    () => new Set((mainPlaylist?.tracks ?? []).map((track) => track.uid)),
    [mainPlaylist],
  );

  const collections = useMemo<LibraryCollection[]>(
    () => [
      { id: FAVORITES_COLLECTION_ID, name: "我的最爱", kind: "favorites", tracks: favorites },
      ...playlists.map((playlist) => ({
        id: playlist.id,
        name: playlist.name,
        kind: playlist.id === MAIN_PLAYLIST_ID ? ("playlist" as const) : ("custom" as const),
        tracks: playlist.tracks,
      })),
    ],
    [favorites, playlists],
  );

  const selected = collections.find((collection) => collection.id === selectedId) ?? collections[0];
  const first = selected.tracks[0];

  return (
    <section className="music-library-view" data-reveal>
      <header className="music-library-hero">
        {first ? (
          <MusicCover src={first.cover} alt={selected.name} className="music-library-hero-cover" />
        ) : (
          <span className="music-library-hero-cover music-library-hero-icon" aria-hidden="true">
            {selected.kind === "favorites" ? <HeartIcon filled /> : <PlaylistIcon />}
          </span>
        )}
        <div className="music-library-hero-copy">
          <span className="music-library-hero-kicker">
            {selected.kind === "favorites"
              ? "我喜欢的音乐"
              : selected.id === MAIN_PLAYLIST_ID
                ? "默认播放列表"
                : "自建歌单"}
          </span>
          <h2 title={selected.name}>{selected.name}</h2>
          <p>
            {selected.tracks.length} 首歌曲{first ? ` · ${first.artists.join(" / ")}《${first.title}》等` : ""}
          </p>
        </div>
        <button
          type="button"
          className="music-library-playall"
          disabled={!first}
          onClick={() => first && onPlayTrack(first, selected.tracks)}
        >
          <PlayIcon />
          播放全部
        </button>
      </header>

      <div
        className="music-group music-library-group"
        style={{ "--source-accent": "var(--hd-teal)" } as CSSProperties}
      >
        {selected.tracks.length ? (
          <div className="music-track-list">
            {selected.tracks.map((track, index) => (
              <MusicTrackRow
                key={track.uid}
                index={index}
                track={track}
                active={currentUid === track.uid}
                playing={isPlaying && currentUid === track.uid}
                favorite={favoriteUids.has(track.uid)}
                inPlaylist={playlistUids.has(track.uid)}
                onPlay={(item) => onPlayTrack(item, selected.tracks)}
                onToggleFavorite={library.toggleFavorite}
                onTogglePlaylist={library.toggleMainPlaylist}
              />
            ))}
          </div>
        ) : (
          <div className="music-library-empty">
            <span className="music-library-empty-icon" aria-hidden="true">
              {selected.kind === "favorites" ? <HeartIcon /> : <PlaylistIcon />}
            </span>
            <strong>{selected.kind === "favorites" ? "还没有收藏歌曲" : "这个歌单还没有歌曲"}</strong>
            <p>
              {selected.id === MAIN_PLAYLIST_ID
                ? "在搜索结果里点歌曲右侧的小心心收藏，或点列表图标加入播放列表。"
                : "在搜索结果里点列表图标加入播放列表，再在播放列表面板里把歌曲添加到这个歌单。"}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
