import { useState } from "react";
import type { MusicTrack } from "../../api/types";
import { MAIN_PLAYLIST_ID, type MusicLibraryApi } from "../../hooks/useMusicLibrary";
import { CloseIcon, HeartIcon, PlaylistIcon } from "../music/icons";
import MusicCover from "../music/MusicCover";

interface StagePlaylistPanelProps {
  library: MusicLibraryApi;
  currentUid?: string;
  /** 点击歌曲即可在沉浸歌词里切歌 */
  onSelect: (track: MusicTrack) => void;
  onClose: () => void;
}

type StageTab = "favorites" | "playlists";

/** 沉浸歌词里的播放列表面板：展示我的最爱与歌单歌曲，可直接切歌、收藏与新建歌单 */
export default function StagePlaylistPanel({
  library,
  currentUid,
  onSelect,
  onClose,
}: StagePlaylistPanelProps) {
  const { favorites, playlists } = library.library;
  const mainPlaylist = playlists.find((item) => item.id === MAIN_PLAYLIST_ID) ?? playlists[0];
  const [tab, setTab] = useState<StageTab>("playlists");
  const [activePlaylistId, setActivePlaylistId] = useState(MAIN_PLAYLIST_ID);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const activePlaylist = playlists.find((item) => item.id === activePlaylistId) ?? mainPlaylist;
  const isFavorite = (uid: string) => favorites.some((item) => item.uid === uid);

  const createPlaylist = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const id = library.createPlaylist(trimmed);
    setActivePlaylistId(id);
    setCreating(false);
    setNewName("");
  };

  const renderRow = (track: MusicTrack) => {
    const active = currentUid === track.uid;
    const favorite = isFavorite(track.uid);
    const subtitle = [track.artists.join(" / "), track.album].filter(Boolean).join(" · ");
    return (
      <div key={track.uid} className={`stage-pl-track${active ? " is-active" : ""}`}>
        <button
          type="button"
          className="stage-pl-track-main"
          onClick={() => onSelect(track)}
          aria-label={active ? `正在播放 ${track.title}` : `切换播放 ${track.title}`}
        >
          <MusicCover src={track.cover} alt={track.title} className="stage-pl-cover" />
          <span className="stage-pl-copy">
            <strong title={track.title}>{track.title}</strong>
            <small title={subtitle}>{subtitle}</small>
          </span>
          {active ? <span className="stage-pl-playing">播放中</span> : null}
        </button>
        <button
          type="button"
          className={`stage-pl-heart${favorite ? " is-active" : ""}`}
          onClick={() => library.toggleFavorite(track)}
          aria-label={favorite ? `取消收藏 ${track.title}` : `收藏 ${track.title} 到我的最爱`}
          aria-pressed={favorite}
          title={favorite ? "取消收藏" : "收藏到我的最爱"}
        >
          <HeartIcon filled={favorite} />
        </button>
      </div>
    );
  };

  const renderEmpty = (text: string, hint: string) => (
    <div className="stage-pl-empty">
      <PlaylistIcon />
      <strong>{text}</strong>
      <p>{hint}</p>
    </div>
  );

  return (
    <aside className="stage-playlist" role="dialog" aria-label="舞台播放列表">
      <header className="stage-pl-head">
        <div className="stage-pl-title">
          <PlaylistIcon />
          <strong>播放列表</strong>
          <small>点歌曲直接切换</small>
        </div>
        <button type="button" className="stage-picker-close" onClick={onClose} aria-label="关闭播放列表">
          <CloseIcon />
        </button>
      </header>

      <div className="stage-pl-tabs" role="tablist" aria-label="收藏与播放列表">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "favorites"}
          className={`stage-pl-tab${tab === "favorites" ? " is-active" : ""}`}
          onClick={() => setTab("favorites")}
        >
          我的最爱
          <em>{favorites.length}</em>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "playlists"}
          className={`stage-pl-tab${tab === "playlists" ? " is-active" : ""}`}
          onClick={() => setTab("playlists")}
        >
          播放列表
          <em>{playlists.length}</em>
        </button>
      </div>

      <div className="stage-pl-body">
        {tab === "favorites" ? (
          favorites.length ? (
            favorites.map(renderRow)
          ) : (
            renderEmpty("还没有收藏歌曲", "在歌曲右侧点小心心，就能收藏到我的最爱。")
          )
        ) : (
          <>
            <div className="stage-pl-chips" role="tablist" aria-label="选择歌单">
              {playlists.map((playlist) => (
                <button
                  key={playlist.id}
                  type="button"
                  role="tab"
                  aria-selected={playlist.id === activePlaylist.id}
                  className={`stage-pl-chip${playlist.id === activePlaylist.id ? " is-active" : ""}`}
                  onClick={() => setActivePlaylistId(playlist.id)}
                >
                  {playlist.name}
                  <em>{playlist.tracks.length}</em>
                </button>
              ))}
              <button
                type="button"
                className="stage-pl-chip is-new"
                onClick={() => setCreating(true)}
              >
                + 新建
              </button>
            </div>

            {creating ? (
              <form
                className="stage-pl-create"
                onSubmit={(event) => {
                  event.preventDefault();
                  createPlaylist();
                }}
              >
                <input
                  autoFocus
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="新歌单名称"
                  maxLength={24}
                  aria-label="新歌单名称"
                />
                <button type="submit" disabled={!newName.trim()}>
                  创建
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName("");
                  }}
                >
                  取消
                </button>
              </form>
            ) : null}

            {activePlaylist.tracks.length
              ? activePlaylist.tracks.map(renderRow)
              : renderEmpty(
                  "这个歌单还没有歌曲",
                  "在音乐页搜索结果里点列表图标加入播放列表，或把歌曲收藏到我的最爱。",
                )}
          </>
        )}
      </div>
    </aside>
  );
}
