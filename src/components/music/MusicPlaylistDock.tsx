import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MusicTrack } from "../../api/types";
import { MAIN_PLAYLIST_ID, type MusicLibraryApi } from "../../hooks/useMusicLibrary";
import {
  CheckIcon,
  CloseIcon,
  FolderPlusIcon,
  HeartIcon,
  PlaylistAddIcon,
  PlaylistIcon,
  TrashIcon,
} from "./icons";
import MusicCover from "./MusicCover";
import "../../styles/music-playlist.css";

interface MusicPlaylistDockProps {
  library: MusicLibraryApi;
  current: MusicTrack | null;
  onPlay: (track: MusicTrack) => void;
  /** 面板开关由底部播放器的列表图标控制 */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type PanelTab = "favorites" | "playlists";

interface PlaylistTrackRowProps {
  track: MusicTrack;
  active: boolean;
  onPlay: () => void;
  checkbox?: { checked: boolean; onToggle: () => void };
  actions: ReactNode;
}

/** 面板内单首歌曲行：封面 + 标题/歌手，左侧可选勾选框，右侧操作按钮 */
function PlaylistTrackRow({ track, active, onPlay, checkbox, actions }: PlaylistTrackRowProps) {
  const subtitle = [track.artists.join(" / "), track.album].filter(Boolean).join(" · ");
  return (
    <div className={`pl-track${active ? " is-active" : ""}${checkbox?.checked ? " is-selected" : ""}`}>
      {checkbox ? (
        <button
          type="button"
          className={`pl-check${checkbox.checked ? " is-checked" : ""}`}
          role="checkbox"
          aria-checked={checkbox.checked}
          aria-label={`选择 ${track.title}`}
          onClick={checkbox.onToggle}
        >
          {checkbox.checked ? <CheckIcon /> : null}
        </button>
      ) : null}
      <button type="button" className="pl-track-main" onClick={onPlay} aria-label={`播放 ${track.title}`}>
        <MusicCover src={track.cover} alt={track.title} className="pl-track-cover" />
        <span className="pl-track-copy">
          <strong title={track.title}>{track.title}</strong>
          <small title={subtitle}>{subtitle}</small>
        </span>
      </button>
      <span className="pl-track-actions">{actions}</span>
    </div>
  );
}

/** 右下角悬浮播放列表面板：我的最爱、默认播放列表与自建歌单，全部缓存在本地 */
export default function MusicPlaylistDock({
  library,
  current,
  onPlay,
  open,
  onOpenChange,
}: MusicPlaylistDockProps) {
  const { favorites, playlists } = library.library;
  const mainPlaylist = playlists.find((item) => item.id === MAIN_PLAYLIST_ID) ?? playlists[0];

  const [tab, setTab] = useState<PanelTab>("favorites");
  const [activePlaylistId, setActivePlaylistId] = useState(MAIN_PLAYLIST_ID);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [pickerTracks, setPickerTracks] = useState<MusicTrack[] | null>(null);
  const [pickerCreating, setPickerCreating] = useState(false);
  const [pickerName, setPickerName] = useState("");
  const [notice, setNotice] = useState("");
  const noticeTimerRef = useRef<number | undefined>(undefined);

  const activePlaylist = playlists.find((item) => item.id === activePlaylistId) ?? mainPlaylist;
  const isFavorite = (uid: string) => favorites.some((item) => item.uid === uid);
  const selectedCount = selected.size;

  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), []);

  // 切歌单或切 tab 时清掉勾选与待加入目标
  useEffect(() => {
    setSelected(new Set());
    setPickerTracks(null);
    setPickerCreating(false);
    setPickerName("");
  }, [activePlaylistId, tab]);

  const showNotice = (text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(""), 2400);
  };

  const toggleSelected = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const selectedTracks = activePlaylist.tracks.filter((track) => selected.has(track.uid));
  const allSelected = activePlaylist.tracks.length > 0 && selectedCount === activePlaylist.tracks.length;

  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(activePlaylist.tracks.map((track) => track.uid)));
  };

  const openPicker = (tracks: MusicTrack[]) => {
    if (!tracks.length) return;
    setPickerTracks(tracks);
    setPickerCreating(false);
    setPickerName("");
  };

  const closePicker = () => {
    setPickerTracks(null);
    setPickerCreating(false);
    setPickerName("");
  };

  const addToPlaylist = (playlistId: string, name: string, tracks: MusicTrack[]) => {
    library.addTracksToPlaylist(playlistId, tracks);
    closePicker();
    setSelected(new Set());
    showNotice(`已添加到「${name}」`);
  };

  const createPlaylist = (name: string, addTracks?: MusicTrack[]) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = library.createPlaylist(trimmed);
    if (addTracks?.length) {
      library.addTracksToPlaylist(id, addTracks);
      closePicker();
      setSelected(new Set());
      showNotice(`已新建歌单「${trimmed}」并添加 ${addTracks.length} 首`);
      return;
    }
    setActivePlaylistId(id);
    setCreating(false);
    setNewName("");
    showNotice(`已新建歌单「${trimmed}」`);
  };

  const deletePlaylist = () => {
    const target = activePlaylist;
    if (target.id === MAIN_PLAYLIST_ID) return;
    library.deletePlaylist(target.id);
    setActivePlaylistId(MAIN_PLAYLIST_ID);
    showNotice(`已删除歌单「${target.name}」`);
  };

  const renderFavorites = () => {
    if (!favorites.length) {
      return (
        <div className="pl-empty">
          <span className="pl-empty-icon">
            <HeartIcon />
          </span>
          <strong>还没有收藏歌曲</strong>
          <p>在搜索结果的歌曲右侧点小心心，就能收藏到这里。</p>
        </div>
      );
    }
    return (
      <div className="pl-track-list">
        {favorites.map((track) => (
          <PlaylistTrackRow
            key={track.uid}
            track={track}
            active={current?.uid === track.uid}
            onPlay={() => onPlay(track)}
            actions={
              <button
                type="button"
                className="pl-action is-favorite is-active"
                onClick={() => library.toggleFavorite(track)}
                aria-label={`取消收藏 ${track.title}`}
                title="取消收藏"
              >
                <HeartIcon filled />
              </button>
            }
          />
        ))}
      </div>
    );
  };

  const renderPicker = (tracks: MusicTrack[]) => (
    <div className="pl-picker">
      <header className="pl-picker-head">
        <strong>把 {tracks.length} 首歌添加到</strong>
        <button type="button" className="pl-icon-btn" onClick={closePicker} aria-label="取消添加到歌单">
          <CloseIcon />
        </button>
      </header>
      <div className="pl-picker-list">
        {playlists.map((playlist) => (
          <button
            key={playlist.id}
            type="button"
            className="pl-picker-item"
            onClick={() => addToPlaylist(playlist.id, playlist.name, tracks)}
          >
            <span className="pl-picker-name">{playlist.name}</span>
            <small>{playlist.tracks.length} 首</small>
          </button>
        ))}
      </div>
      {pickerCreating ? (
        <form
          className="pl-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            createPlaylist(pickerName, tracks);
          }}
        >
          <input
            autoFocus
            value={pickerName}
            onChange={(event) => setPickerName(event.target.value)}
            placeholder="新歌单名称"
            maxLength={24}
            aria-label="新歌单名称"
          />
          <button type="submit" disabled={!pickerName.trim()}>
            创建并添加
          </button>
          <button type="button" onClick={() => setPickerCreating(false)}>
            取消
          </button>
        </form>
      ) : (
        <button type="button" className="pl-picker-new" onClick={() => setPickerCreating(true)}>
          + 新建歌单并添加
        </button>
      )}
    </div>
  );

  const renderPlaylists = () => {
    if (pickerTracks) return renderPicker(pickerTracks);
    return (
      <>
        <div className="pl-chips" role="tablist" aria-label="播放列表与歌单">
          {playlists.map((playlist) => (
            <button
              key={playlist.id}
              type="button"
              role="tab"
              aria-selected={playlist.id === activePlaylist.id}
              className={`pl-chip${playlist.id === activePlaylist.id ? " is-active" : ""}`}
              onClick={() => setActivePlaylistId(playlist.id)}
            >
              {playlist.name}
              <em>{playlist.tracks.length}</em>
            </button>
          ))}
          <button type="button" className="pl-chip is-new" onClick={() => setCreating(true)}>
            + 新建
          </button>
        </div>

        {creating ? (
          <form
            className="pl-create-form"
            onSubmit={(event) => {
              event.preventDefault();
              createPlaylist(newName);
            }}
          >
            <input
              autoFocus
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="歌单名称，如：通勤循环"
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

        <div className="pl-list-head">
          <div>
            <strong>{activePlaylist.name}</strong>
            <small>
              {activePlaylist.id === MAIN_PLAYLIST_ID
                ? "搜索结果里点列表图标即可加入 · 勾选后可添加到其他歌单"
                : `${activePlaylist.tracks.length} 首 · 勾选后可添加到其他歌单`}
            </small>
          </div>
          {activePlaylist.id !== MAIN_PLAYLIST_ID ? (
            <button
              type="button"
              className="pl-icon-btn is-danger"
              onClick={deletePlaylist}
              aria-label={`删除歌单 ${activePlaylist.name}`}
              title="删除歌单"
            >
              <TrashIcon />
            </button>
          ) : null}
        </div>

        {activePlaylist.tracks.length ? (
          <>
            <div className="pl-toolbar">
              <button type="button" className="pl-toolbar-btn" onClick={toggleSelectAll}>
                {allSelected ? "取消全选" : "全选"}
              </button>
              <span>已选 {selectedCount} 首</span>
              <button
                type="button"
                className="pl-toolbar-btn is-primary"
                disabled={!selectedCount}
                onClick={() => openPicker(selectedTracks)}
              >
                <PlaylistAddIcon />
                添加到歌单
              </button>
            </div>
            <div className="pl-track-list">
              {activePlaylist.tracks.map((track) => (
                <PlaylistTrackRow
                  key={track.uid}
                  track={track}
                  active={current?.uid === track.uid}
                  onPlay={() => onPlay(track)}
                  checkbox={{
                    checked: selected.has(track.uid),
                    onToggle: () => toggleSelected(track.uid),
                  }}
                  actions={
                    <>
                      <button
                        type="button"
                        className={`pl-action is-favorite${isFavorite(track.uid) ? " is-active" : ""}`}
                        onClick={() => library.toggleFavorite(track)}
                        aria-label={isFavorite(track.uid) ? `取消收藏 ${track.title}` : `收藏 ${track.title} 到我的最爱`}
                        title={isFavorite(track.uid) ? "取消收藏" : "收藏到我的最爱"}
                      >
                        <HeartIcon filled={isFavorite(track.uid)} />
                      </button>
                      <button
                        type="button"
                        className="pl-action"
                        onClick={() => openPicker([track])}
                        aria-label={`把 ${track.title} 添加到其他歌单`}
                        title="添加到其他歌单"
                      >
                        <FolderPlusIcon />
                      </button>
                      <button
                        type="button"
                        className="pl-action is-danger"
                        onClick={() => library.removeFromPlaylist(activePlaylist.id, track.uid)}
                        aria-label={`从 ${activePlaylist.name} 移除 ${track.title}`}
                        title="从当前列表移除"
                      >
                        <TrashIcon />
                      </button>
                    </>
                  }
                />
              ))}
            </div>
          </>
        ) : (
          <div className="pl-empty">
            <span className="pl-empty-icon">
              <PlaylistIcon />
            </span>
            <strong>{activePlaylist.id === MAIN_PLAYLIST_ID ? "播放列表还是空的" : "这个歌单还没有歌曲"}</strong>
            <p>
              {activePlaylist.id === MAIN_PLAYLIST_ID
                ? "在搜索结果的歌曲右侧点列表图标，就能加入播放列表。"
                : "到播放列表里勾选歌曲，再点「添加到歌单」选这个歌单。"}
            </p>
          </div>
        )}
      </>
    );
  };

  if (!open) return null;

  return (
    <div className="music-playlist-dock">
      <section className="pl-panel" role="dialog" aria-label="我的最爱与播放列表">
          <header className="pl-header">
            {current ? (
              <>
                <MusicCover src={current.cover} alt={current.title} className="pl-header-cover" />
                <div className="pl-header-meta">
                  <strong title={current.title}>{current.title}</strong>
                  <small title={current.artists.join(" / ")}>{current.artists.join(" / ")}</small>
                </div>
                <button
                  type="button"
                  className={`pl-heart${isFavorite(current.uid) ? " is-active" : ""}`}
                  onClick={() => library.toggleFavorite(current)}
                  aria-label={isFavorite(current.uid) ? "取消收藏当前歌曲" : "收藏当前歌曲"}
                  aria-pressed={isFavorite(current.uid)}
                  title={isFavorite(current.uid) ? "取消收藏" : "收藏当前歌曲"}
                >
                  <HeartIcon filled={isFavorite(current.uid)} />
                </button>
              </>
            ) : (
              <>
                <span className="pl-header-cover pl-header-placeholder" aria-hidden="true">
                  <PlaylistIcon />
                </span>
                <div className="pl-header-meta">
                  <strong>我的音乐收藏</strong>
                  <small>收藏与歌单缓存在本地浏览器</small>
                </div>
              </>
            )}
            <button
              type="button"
              className="pl-icon-btn pl-close"
              onClick={() => onOpenChange(false)}
              aria-label="收起播放列表"
              title="收起"
            >
              <CloseIcon />
            </button>
          </header>

          <div className="pl-tabs" role="tablist" aria-label="收藏与播放列表">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "favorites"}
              className={`pl-tab${tab === "favorites" ? " is-active" : ""}`}
              onClick={() => setTab("favorites")}
            >
              我的最爱
              <em>{favorites.length}</em>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "playlists"}
              className={`pl-tab${tab === "playlists" ? " is-active" : ""}`}
              onClick={() => setTab("playlists")}
            >
              播放列表
              <em>{playlists.length}</em>
            </button>
          </div>

          <div className="pl-body">{tab === "favorites" ? renderFavorites() : renderPlaylists()}</div>

          {notice ? (
            <p className="pl-notice" role="status">
              {notice}
            </p>
          ) : null}
        </section>
    </div>
  );
}
