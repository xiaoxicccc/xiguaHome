import { useCallback, useEffect, useState } from "react";
import type { MusicTrack } from "../api/types";

/** 默认播放列表 id：搜索结果里的“加入播放列表”直接进入这里 */
export const MAIN_PLAYLIST_ID = "playlist";

export interface MusicPlaylist {
  id: string;
  name: string;
  tracks: MusicTrack[];
}

export interface MusicLibraryState {
  favorites: MusicTrack[];
  playlists: MusicPlaylist[];
}

const STORAGE_KEY = "haidou_music_library_v1";

const createEmptyState = (): MusicLibraryState => ({
  favorites: [],
  playlists: [{ id: MAIN_PLAYLIST_ID, name: "播放列表", tracks: [] }],
});

// 本地缓存属于外部数据，读取时做最小结构校验，坏数据直接回退为空库
const readLibrary = (): MusicLibraryState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<MusicLibraryState>;
    const playlists = Array.isArray(parsed.playlists) ? parsed.playlists : [];
    const main = playlists.find((item) => item.id === MAIN_PLAYLIST_ID);
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      playlists: [
        main ?? { id: MAIN_PLAYLIST_ID, name: "播放列表", tracks: [] },
        ...playlists.filter((item) => item.id !== MAIN_PLAYLIST_ID),
      ],
    };
  } catch {
    return createEmptyState();
  }
};

const createPlaylistId = () =>
  `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const withUniqueTracks = (existing: MusicTrack[], incoming: MusicTrack[]) => {
  const seen = new Set(existing.map((track) => track.uid));
  const appended = incoming.filter((track) => {
    if (seen.has(track.uid)) return false;
    seen.add(track.uid);
    return true;
  });
  return appended.length ? [...existing, ...appended] : existing;
};

/** 音乐收藏与歌单：状态与 localStorage 同步，刷新页面后仍保留 */
export function useMusicLibrary() {
  const [library, setLibrary] = useState<MusicLibraryState>(readLibrary);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
  }, [library]);

  const toggleFavorite = useCallback((track: MusicTrack) => {
    setLibrary((prev) => {
      const exists = prev.favorites.some((item) => item.uid === track.uid);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((item) => item.uid !== track.uid)
          : [track, ...prev.favorites],
      };
    });
  }, []);

  /** 搜索结果一键加入默认播放列表；已在其中则移出 */
  const toggleMainPlaylist = useCallback((track: MusicTrack) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((playlist) => {
        if (playlist.id !== MAIN_PLAYLIST_ID) return playlist;
        const exists = playlist.tracks.some((item) => item.uid === track.uid);
        return {
          ...playlist,
          tracks: exists
            ? playlist.tracks.filter((item) => item.uid !== track.uid)
            : [track, ...playlist.tracks],
        };
      }),
    }));
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, uid: string) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((playlist) =>
        playlist.id === playlistId
          ? { ...playlist, tracks: playlist.tracks.filter((item) => item.uid !== uid) }
          : playlist,
      ),
    }));
  }, []);

  /** 把选中的歌加入目标歌单（去重追加） */
  const addTracksToPlaylist = useCallback((playlistId: string, tracks: MusicTrack[]) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((playlist) =>
        playlist.id === playlistId
          ? { ...playlist, tracks: withUniqueTracks(playlist.tracks, tracks) }
          : playlist,
      ),
    }));
  }, []);

  const createPlaylist = useCallback((name: string) => {
    const id = createPlaylistId();
    const trimmed = name.trim();
    if (!trimmed) return id;
    setLibrary((prev) => ({
      ...prev,
      playlists: [...prev.playlists, { id, name: trimmed, tracks: [] }],
    }));
    return id;
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    if (id === MAIN_PLAYLIST_ID) return;
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((playlist) => playlist.id !== id),
    }));
  }, []);

  return {
    library,
    toggleFavorite,
    toggleMainPlaylist,
    removeFromPlaylist,
    addTracksToPlaylist,
    createPlaylist,
    deletePlaylist,
  };
}

export type MusicLibraryApi = ReturnType<typeof useMusicLibrary>;
