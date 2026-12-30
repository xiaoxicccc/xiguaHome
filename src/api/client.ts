import type {
  AugmentRanking,
  AugmentRarityPayload,
  ChampionDetail,
  ChampionRanking,
  ChampionRosterPayload,
  FunStatsPayload,
  ItemRanking,
  MusicLyrics,
  MusicSearchResult,
  MusicTrack,
  PlayerData,
  PlayerResponse,
  RankingPayload,
} from "./types";

/** 排行接口的路径片段 */
export type RankEndpoint = "champion" | "augment" | "item";

type RankingByEndpoint = {
  champion: RankingPayload<ChampionRanking>;
  augment: RankingPayload<AugmentRanking>;
  item: RankingPayload<ItemRanking>;
};

/** 上游明确返回「查不到玩家」时抛出，便于页面区分网络错误 */
export class PlayerNotFoundError extends Error {}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload) {
    throw new Error(payload?.error || "数据服务暂时不可用");
  }
  return payload as T;
}

/** 查询玩家战绩；上游业务错误（未查到玩家）会带 message 抛出 */
export async function fetchPlayer(
  gameName: string,
  tagLine: string,
  signal?: AbortSignal,
): Promise<PlayerData> {
  const query = `gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}`;
  const payload = await getJson<PlayerResponse>(`/api/player?${query}`, signal);
  if (payload.code !== 200 || !payload.data) {
    throw new PlayerNotFoundError(
      payload.message || "请检查昵称与编号是否准确，例如 南京小野猫#17566。",
    );
  }
  return payload.data;
}

/** 排行数据；refresh 用于跳过服务端缓存，修复上游数据回填期间的旧数据 */
export function fetchRanking<E extends RankEndpoint>(
  endpoint: E,
  signal?: AbortSignal,
  refresh = false,
): Promise<RankingByEndpoint[E]> {
  const query = refresh ? "?refresh=1" : "";
  return getJson<RankingByEndpoint[E]>(`/api/rankings/${endpoint}${query}`, signal);
}

/** 英雄职业与名册资源，用于英雄排行页的分路筛选与左侧头像矩阵 */
export function fetchChampionRoster(
  signal?: AbortSignal,
  refresh = false,
): Promise<ChampionRosterPayload> {
  const query = refresh ? "?refresh=1" : "";
  return getJson<ChampionRosterPayload>(`/api/champion-roster${query}`, signal);
}

/** 海克斯稀有度概率统计 */
export function fetchAugmentRarity(signal?: AbortSignal): Promise<AugmentRarityPayload> {
  return getJson<AugmentRarityPayload>("/api/augment-rarity", signal);
}

/** 组合榜单：海克斯协同、英雄搭档与克制 */
export function fetchFunStats(signal?: AbortSignal): Promise<FunStatsPayload> {
  return getJson<FunStatsPayload>("/api/fun-stats", signal);
}

/** 单个英雄的详细推荐数据 */
export async function fetchChampionDetail(
  id: number,
  signal?: AbortSignal,
): Promise<ChampionDetail> {
  const payload = await getJson<ChampionDetail & { error?: string }>(
    `/api/champion-detail?id=${id}`,
    signal,
  );
  if (!payload.champion) throw new Error("英雄数据暂时不可用");
  return payload;
}

interface MusicSearchOptions {
  page?: number;
  /** 只搜索指定音源，用于音源 tab 的独立分页 */
  source?: string;
}

/** 多音源聚合搜索歌曲（分页） */
export function searchMusic(
  keyword: string,
  options: MusicSearchOptions = {},
  signal?: AbortSignal,
): Promise<MusicSearchResult> {
  const params = new URLSearchParams({ q: keyword, page: String(options.page ?? 1) });
  if (options.source) params.set("source", options.source);
  return getJson<MusicSearchResult>(`/api/music/search?${params.toString()}`, signal);
}

/** 获取当前歌曲歌词，非网易云音源会由服务端跨源匹配 */
export function fetchMusicLyrics(
  track: MusicTrack,
  signal?: AbortSignal,
): Promise<MusicLyrics> {
  const params = new URLSearchParams({
    uid: track.uid,
    title: track.title,
    artist: track.artists[0] || "",
    duration: String(track.duration || 0),
  });
  return getJson<MusicLyrics>(`/api/music/lyrics?${params.toString()}`, signal);
}

/** 经站内代理试听的音频地址 */
export function musicStreamUrl(uid: string): string {
  return `/api/music/stream?uid=${encodeURIComponent(uid)}`;
}
