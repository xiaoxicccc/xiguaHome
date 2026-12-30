import SearchBanner from "../components/common/SearchBanner";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Button, Card, NoData, Skeleton } from "animal-island-ui";
import { searchMusic } from "../api/client";
import type { MusicSourceMeta, MusicTrack } from "../api/types";
import { useReveal } from "../animations/gsap";
import { FilterChip } from "../components/common/ui";
import MusicLibraryHome, { FAVORITES_COLLECTION_ID } from "../components/music/MusicLibraryHome";
import { HeartIcon, PlaylistIcon } from "../components/music/icons";
import MusicPlayer from "../components/music/MusicPlayer";
import MusicPlaylistDock from "../components/music/MusicPlaylistDock";
import MusicTrackRow from "../components/music/MusicTrackRow";
import { MAIN_PLAYLIST_ID, useMusicLibrary } from "../hooks/useMusicLibrary";
import { resolveMusicSourceMeta } from "../lib/music";
import "../styles/music.css";

const SUGGESTIONS = ["周杰伦", "陈奕迅", "王力宏", "薛之谦", "许嵩"];
const PAGE_SIZE = 10;
const SKELETON_ROWS = [0, 1, 2, 3, 4, 5];

interface CurrentTrack {
  track: MusicTrack;
  source: MusicSourceMeta;
}

/** 单个音源当前页的状态：每个音源各自记住页码、结果与加载状态 */
interface SourceView {
  meta: MusicSourceMeta;
  tracks: MusicTrack[];
  page: number;
  hasMore: boolean;
  ms: number;
  error: string;
  loading: boolean;
}

const cacheKey = (keyword: string, source: string, page: number) => `${keyword}|${source}|${page}`;

const LAST_TRACK_STORAGE_KEY = "haidou_music_last_track";

/** 读取上一次播放的歌曲，进入页面时默认恢复为暂停状态 */
const readLastTrack = (): CurrentTrack | null => {
  try {
    const raw = localStorage.getItem(LAST_TRACK_STORAGE_KEY);
    if (!raw) return null;
    const track = JSON.parse(raw) as MusicTrack;
    if (!track?.uid || !track.title) return null;
    return { track, source: resolveMusicSourceMeta(track.source, {}) };
  } catch {
    return null;
  }
};

export default function MusicPage() {
  const scopeRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const cacheRef = useRef(new Map<string, SourceView>());
  const searchTokenRef = useRef(0);

  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [hint, setHint] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [initialMs, setInitialMs] = useState(0);
  const [sourceOrder, setSourceOrder] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, SourceView>>({});
  const [activeSource, setActiveSource] = useState("qq");

  const library = useMusicLibrary();
  const { favorites, playlists } = library.library;
  const [current, setCurrent] = useState<CurrentTrack | null>(readLastTrack);
  const [queue, setQueue] = useState<MusicTrack[]>(() => {
    const last = readLastTrack();
    if (!last) return [];
    const { track } = last;
    const matchedPlaylist = playlists.find((playlist) =>
      playlist.tracks.some((item) => item.uid === track.uid),
    );
    if (matchedPlaylist) return matchedPlaylist.tracks;
    if (favorites.some((item) => item.uid === track.uid)) return favorites;
    return [track];
  });
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [librarySelection, setLibrarySelection] = useState(FAVORITES_COLLECTION_ID);
  const [sidebarCreating, setSidebarCreating] = useState(false);
  const [sidebarName, setSidebarName] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);

  const favoriteUids = useMemo(() => new Set(favorites.map((track) => track.uid)), [favorites]);
  const mainPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === MAIN_PLAYLIST_ID),
    [playlists],
  );
  const playlistUids = useMemo(
    () => new Set((mainPlaylist?.tracks ?? []).map((track) => track.uid)),
    [mainPlaylist],
  );

  useReveal(scopeRef, {
    deps: [searched, activeSource, sources[activeSource]?.page, sources[activeSource]?.loading],
    distance: 8,
    stagger: 0.04,
    duration: 0.35,
  });

  // 新搜索：所有音源都从第 1 页取 10 首，清空之前的页缓存
  useEffect(() => {
    if (!searched) return;
    const controller = new AbortController();
    searchTokenRef.current += 1;
    setLoading(true);
    setError("");
    setSources({});
    setSourceOrder([]);
    cacheRef.current.clear();

    searchMusic(searched, { page: 1 }, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        const next: Record<string, SourceView> = {};
        payload.results.forEach((result) => {
          const view: SourceView = {
            meta: result,
            tracks: result.tracks,
            page: payload.page,
            hasMore: result.hasMore,
            ms: result.ms,
            error: result.error,
            loading: false,
          };
          next[result.key] = view;
          cacheRef.current.set(cacheKey(searched, result.key, payload.page), view);
        });
        setSources(next);
        setSourceOrder(payload.results.map((result) => result.key));
        // 部分音源超时或没有命中时，先展示能浏览的列表。
        const firstMatch = payload.results.find((result) => !result.error && result.tracks.length);
        setActiveSource(firstMatch?.key ?? payload.results[0]?.key ?? "qq");
        setInitialMs(payload.ms);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "音乐搜索服务暂时不可用");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [searched, reloadKey]);

  const runSearch = (value: string) => {
    const keyword = value.trim();
    if (!keyword) {
      setHint("请输入歌曲或歌手名称");
      return;
    }
    setHint("");
    setQuery(keyword);
    if (keyword === searched) setReloadKey((key) => key + 1);
    else setSearched(keyword);
  };

  const handlePlay = (track: MusicTrack, source: MusicSourceMeta, nextQueue?: MusicTrack[]) => {
    if (current?.track.uid !== track.uid) setIsPlaying(false);
    setCurrent({ track, source });
    if (nextQueue) setQueue(nextQueue);
  };

  // 从收藏/歌单点歌：播放队列取所在歌单或我的最爱，保证上一首/下一首与播放模式可用
  const handlePlaySaved = (track: MusicTrack) => {
    const matchedPlaylist = playlists.find((playlist) =>
      playlist.tracks.some((item) => item.uid === track.uid),
    );
    const nextQueue = matchedPlaylist
      ? matchedPlaylist.tracks
      : favorites.some((item) => item.uid === track.uid)
        ? favorites
        : [track];
    handlePlay(track, resolveMusicSourceMeta(track.source, sources), nextQueue);
  };

  // 队列内切歌（上一首/下一首/播完自动切换）：保持当前队列不变
  const handleQueueTrack = (track: MusicTrack) => {
    handlePlay(track, resolveMusicSourceMeta(track.source, sources));
  };

  // 点击左侧歌单：切回音乐库视图并选中对应列表
  const selectLibrary = (id: string) => {
    setLibrarySelection(id);
    setHint("");
    if (searched || loading || error) {
      searchTokenRef.current += 1;
      setSourceOrder([]);
      setSources({});
      setQuery("");
      setSearched("");
      setLoading(false);
      setError("");
    }
  };

  const handleCreateSidebarPlaylist = (event: FormEvent) => {
    event.preventDefault();
    const name = sidebarName.trim();
    if (!name) return;
    const id = library.createPlaylist(name);
    setSidebarName("");
    setSidebarCreating(false);
    selectLibrary(id);
  };

  // 记录上一次播放的歌曲，下次进入页面默认恢复（暂停状态）
  useEffect(() => {
    if (current) localStorage.setItem(LAST_TRACK_STORAGE_KEY, JSON.stringify(current.track));
  }, [current]);

  // 切换某个音源的页码：命中缓存直接展示，否则只请求该音源
  const loadSourcePage = async (sourceKey: string, nextPage: number) => {
    if (nextPage < 1) return;
    const cached = cacheRef.current.get(cacheKey(searched, sourceKey, nextPage));
    if (cached) {
      setSources((prev) =>
        prev[sourceKey] ? { ...prev, [sourceKey]: { ...cached, loading: false } } : prev,
      );
      return;
    }

    const token = searchTokenRef.current;
    const previousPage = sources[sourceKey]?.page ?? 1;
    setSources((prev) =>
      prev[sourceKey]
        ? { ...prev, [sourceKey]: { ...prev[sourceKey], page: nextPage, loading: true, error: "" } }
        : prev,
    );

    try {
      const payload = await searchMusic(searched, { page: nextPage, source: sourceKey });
      if (token !== searchTokenRef.current) return;
      const result = payload.results[0];
      if (!result) return;
      const view: SourceView = {
        meta: result,
        tracks: result.tracks,
        page: payload.page,
        hasMore: result.hasMore,
        ms: result.ms,
        error: result.error,
        loading: false,
      };
      cacheRef.current.set(cacheKey(searched, sourceKey, nextPage), view);
      setSources((prev) => ({ ...prev, [sourceKey]: view }));
    } catch (err) {
      if (token !== searchTokenRef.current) return;
      setSources((prev) =>
        prev[sourceKey]
          ? {
              ...prev,
              [sourceKey]: {
                ...prev[sourceKey],
                page: previousPage,
                loading: false,
                error: err instanceof Error ? err.message : "加载失败",
              },
            }
          : prev,
      );
    }
  };

  const activeView = sources[activeSource];

  const changePage = (nextPage: number) => {
    if (!activeView || activeView.loading || nextPage < 1 || nextPage === activeView.page) return;
    loadSourcePage(activeSource, nextPage);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="music-page" data-searching={Boolean(searched)} ref={scopeRef}>
      <SearchBanner
        music
        value={query}
        onChange={(text) => {
          setQuery(text);
          if (hint) setHint("");
        }}
        onSubmit={() => runSearch(query)}
        loading={loading}
        hint={hint}
      >
        {" "}
        <div className="music-quick">
          <span>快捷搜索</span>
          {SUGGESTIONS.map((item) => (
            <FilterChip key={item} active={searched === item} onClick={() => runSearch(item)}>
              {item}
            </FilterChip>
          ))}
        </div>
      </SearchBanner>
      <div className="music-workspace">
        <aside className="music-sidebar" aria-label="我的歌单">
          <div className="music-sidebar-block">
            <p className="music-sidebar-label">我的音乐</p>
            <button
              type="button"
              className={`music-sidebar-item${!searched && librarySelection === FAVORITES_COLLECTION_ID ? " is-active" : ""}`}
              onClick={() => selectLibrary(FAVORITES_COLLECTION_ID)}
            >
              <HeartIcon filled={!searched && librarySelection === FAVORITES_COLLECTION_ID} />
              <span>我的最爱</span>
              <em>{favorites.length}</em>
            </button>
          </div>

          <div className="music-sidebar-block">
            <div className="music-sidebar-title-row">
              <p className="music-sidebar-label">播放列表</p>
              <button
                type="button"
                className="music-sidebar-new"
                onClick={() => setSidebarCreating((value) => !value)}
              >
                {sidebarCreating ? "取消" : "+ 新建"}
              </button>
            </div>
            {sidebarCreating ? (
              <form className="music-sidebar-form" onSubmit={handleCreateSidebarPlaylist}>
                <input
                  autoFocus
                  value={sidebarName}
                  onChange={(event) => setSidebarName(event.target.value)}
                  placeholder="歌单名称"
                  maxLength={24}
                  aria-label="新歌单名称"
                />
                <button type="submit" disabled={!sidebarName.trim()}>
                  保存
                </button>
              </form>
            ) : null}
            <div className="music-sidebar-list">
              {playlists.map((playlist) => {
                const active = !searched && librarySelection === playlist.id;
                return (
                  <button
                    key={playlist.id}
                    type="button"
                    className={`music-sidebar-item${active ? " is-active" : ""}`}
                    onClick={() => selectLibrary(playlist.id)}
                  >
                    <PlaylistIcon />
                    <span title={playlist.name}>{playlist.name}</span>
                    <em>{playlist.tracks.length}</em>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div className="music-main">
          {!loading && !error && sourceOrder.length ? (
            <>
              <div className="music-summary" data-reveal>
                <span>
                  「{searched}」搜索结果 <strong>{sourceOrder.length}</strong> 个音源
                </span>
                <span>
                  每页 {PAGE_SIZE} 首 · 耗时 {(initialMs / 1000).toFixed(1)} 秒
                </span>
              </div>

              <div className="music-source-tabs" role="tablist" aria-label="音源切换" data-reveal>
                {sourceOrder.map((key) => {
                  const view = sources[key];
                  if (!view) return null;
                  return (
                    <FilterChip
                      key={key}
                      active={key === activeSource}
                      onClick={() => setActiveSource(key)}
                    >
                      <span
                        className="music-tab-dot"
                        style={{ background: view.meta.accent }}
                        aria-hidden="true"
                      />
                      {view.meta.name}
                    </FilterChip>
                  );
                })}
              </div>
            </>
          ) : null}

          <div className="music-layout">
            <div className="music-results" ref={resultsRef}>
              {loading ? (
                <Card className="music-placeholder-card">
                  <p className="music-loading-tip">正在同时搜索多个音源…</p>
                  <div className="music-skeleton-list">
                    {SKELETON_ROWS.map((item) => (
                      <Skeleton key={item} variant="rect" heightValue={64} />
                    ))}
                  </div>
                </Card>
              ) : null}

              {!loading && error ? (
                <NoData
                  variant="default"
                  title="搜索失败"
                  description={error}
                  bordered
                  extra={<Button onClick={() => setReloadKey((key) => key + 1)}>重新搜索</Button>}
                />
              ) : null}

              {!loading && !error && sourceOrder.length ? (
                <>
                  {activeView?.loading ? (
                    <Card className="music-placeholder-card">
                      <p className="music-loading-tip">
                        正在加载 {activeView.meta.name} 第 {activeView.page} 页…
                      </p>
                      <div className="music-skeleton-list">
                        {SKELETON_ROWS.map((item) => (
                          <Skeleton key={item} variant="rect" heightValue={64} />
                        ))}
                      </div>
                    </Card>
                  ) : activeView ? (
                    <>
                      <section
                        className="music-group"
                        key={activeSource}
                        style={{ "--source-accent": activeView.meta.accent } as CSSProperties}
                      >
                        <header className="music-group-head">
                          <span className="music-source-dot" aria-hidden="true" />
                          <h2>{activeView.meta.name}</h2>
                          <span className="music-group-meta">
                            第 {activeView.page} 页 · 本页 {activeView.tracks.length} 首 ·{" "}
                            {activeView.ms} ms
                          </span>
                        </header>

                        {activeView.error ? (
                          <p className="music-source-error" role="status">
                            该音源暂时不可用：{activeView.error}
                          </p>
                        ) : activeView.tracks.length ? (
                          <div className="music-track-list">
                            {activeView.tracks.map((track, index) => (
                              <MusicTrackRow
                                key={track.uid}
                                index={index}
                                track={track}
                                active={current?.track.uid === track.uid}
                                playing={isPlaying && current?.track.uid === track.uid}
                                favorite={favoriteUids.has(track.uid)}
                                inPlaylist={playlistUids.has(track.uid)}
                                onPlay={(item) =>
                                  handlePlay(item, activeView.meta, activeView.tracks)
                                }
                                onToggleFavorite={library.toggleFavorite}
                                onTogglePlaylist={library.toggleMainPlaylist}
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="music-source-empty">该音源这一页没有更多歌曲</p>
                        )}

                        <p className="music-group-note">{activeView.meta.note}</p>

                        {activeView.page > 1 || activeView.hasMore ? (
                          <nav className="music-pagination" aria-label="搜索结果分页" data-reveal>
                            <button
                              type="button"
                              className="music-pagination-btn"
                              onClick={() => changePage(activeView.page - 1)}
                              disabled={activeView.page <= 1}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path
                                  d="m14.5 6-6 6 6 6"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              上一页
                            </button>
                            <span className="music-pagination-current" aria-current="page">
                              第 <strong>{activeView.page}</strong> 页
                            </span>
                            <button
                              type="button"
                              className="music-pagination-btn"
                              onClick={() => changePage(activeView.page + 1)}
                              disabled={!activeView.hasMore}
                            >
                              下一页
                              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path
                                  d="m9.5 6 6 6-6 6"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </button>
                          </nav>
                        ) : null}
                      </section>
                    </>
                  ) : (
                    <NoData
                      variant="default"
                      title="没有找到相关歌曲"
                      description="换个关键词，或切换其他音源再试试"
                      bordered
                    />
                  )}
                </>
              ) : null}

              {!loading && !error && !searched ? (
                <MusicLibraryHome
                  key={librarySelection}
                  library={library}
                  selectedId={librarySelection}
                  currentUid={current?.track.uid}
                  isPlaying={isPlaying}
                  onPlayTrack={(track, nextQueue) =>
                    handlePlay(track, resolveMusicSourceMeta(track.source, sources), nextQueue)
                  }
                />
              ) : null}
            </div>

            <MusicPlayer
              track={current?.track ?? null}
              source={current?.source}
              onPlayingChange={setIsPlaying}
              library={library}
              onSelectTrack={handlePlaySaved}
              queue={queue}
              onQueueTrack={handleQueueTrack}
              playlistOpen={playlistOpen}
              onTogglePlaylist={() => setPlaylistOpen((open) => !open)}
            />
          </div>
        </div>
      </div>

      <MusicPlaylistDock
        library={library}
        current={current?.track ?? null}
        onPlay={handlePlaySaved}
        open={playlistOpen}
        onOpenChange={setPlaylistOpen}
      />
    </div>
  );
}
