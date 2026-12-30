import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { decompress as decompressZstd } from "./zstd.mjs";

const PUBLIC_DIR = fileURLToPath(new URL("./public/", import.meta.url));
const UPSTREAM_ORIGIN = "https://api.aramkit.cn";
const UPSTREAM = `${UPSTREAM_ORIGIN}/web/rating`;
const DATA_HOST = "https://data.aramkit.cn";
const DATA_ORIGIN = "https://aramkit.cn";
const DATA_SITE = `${DATA_ORIGIN}/`;
const RATING_CHALLENGE_PREFIX = "aramkit-web-rating-v1";
const PORT = Number(process.env.PORT) || 8000;
const CACHE_TTL = 10 * 60 * 1000;
const VERSION_TTL = 6 * 60 * 60 * 1000;
// 上游数据会在版本发布后继续回填，缓存过长会让不完整数据长时间驻留
const RANKING_TTL = 5 * 60 * 1000;
const RANKING_FILES = {
  champion: "champion-rankings.json",
  augment: "augment-rankings.json",
  item: "item-rankings.json",
};
const cache = new Map();
const inflight = new Map();
const rankingCache = new Map();
const detailCache = new Map();
let versionCache = null;
let rarityCache = null;
let funCache = null;
let rosterCache = null;
const CHAMPION_ROLE_ORDER = ["Assassin", "Fighter", "Mage", "Marksman", "Support", "Tank"];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

/** 计算上游玩家接口要求的挑战 nonce：摘要后拼接递增序号，找到前 12 位为 0 的哈希 */
function createRatingNonce(gameName, tagLine, bucket) {
  const seed = `${RATING_CHALLENGE_PREFIX}\n${gameName}\n${tagLine}\n${bucket}`;
  const digest = createHash("sha256").update(seed).digest().subarray(0, 16).toString("hex");
  for (let nonce = 0; ; nonce += 1) {
    const hash = createHash("sha256").update(`${digest}:${nonce}`).digest();
    if (hash[0] === 0 && (hash[1] & 0xf0) === 0) return nonce;
  }
}

/** 读取并缓存上游玩家数据，避免同一玩家被连续刷新时反复请求 */
async function fetchPlayer(gameName, tagLine) {
  const key = `${gameName}#${tagLine}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return { status: hit.status, body: hit.body };
  if (inflight.has(key)) return inflight.get(key);

  const bucket = Math.floor(Date.now() / 60000);
  const nonce = createRatingNonce(gameName, tagLine, bucket);
  const url = `${UPSTREAM}?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}&bucket=${bucket}&nonce=${nonce}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  const task = (async () => {
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          accept: "application/json",
          origin: DATA_ORIGIN,
          referer: DATA_SITE,
        },
      });
      const body = await res.text();
      const result = { status: res.status, body };
      if (res.ok) cache.set(key, { ...result, at: Date.now() });
      return result;
    } finally {
      clearTimeout(timer);
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  return task;
}

/** 带超时的上游文本请求，兼容上游 CDN 固定返回的 zstd 压缩 */
async function fetchText(url, accept, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept } });
    if (!res.ok) throw new Error(`上游返回 ${res.status}`);
    // Node 20 的 fetch 不会解 zstd，会原样返回压缩字节；Node 24+ 会自动解压但保留响应头
    if (res.headers.get("content-encoding")?.toLowerCase().includes("zstd")) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      const isZstdFrame =
        bytes[0] === 0x28 && bytes[1] === 0xb5 && bytes[2] === 0x2f && bytes[3] === 0xfd;
      return new TextDecoder().decode(isZstdFrame ? decompressZstd(bytes) : bytes);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** 从站点 HTML 解析当前数据版本，缓存 6 小时 */
async function resolveDataVersion() {
  if (versionCache && Date.now() - versionCache.at < VERSION_TTL) return versionCache.value;
  const html = await fetchText(DATA_SITE, "text/html");
  const path = html.match(/dataPath:"([^"]+)"/)?.[1];
  const resourcePath = html.match(/resourcePath:"([^"]+)"/)?.[1];
  const dataDate = html.match(/dataDate:"([^"]+)"/)?.[1] || "";
  if (!path) throw new Error("未能解析数据版本");
  const value = { path, resourcePath, dataDate };
  versionCache = { value, at: Date.now() };
  return value;
}

/** 拉取排行数据，30 分钟内复用缓存 */
async function fetchRanking(type) {
  const file = RANKING_FILES[type];
  if (!file) throw new Error("未知排行类型");

  const hit = rankingCache.get(type);
  if (hit && Date.now() - hit.at < RANKING_TTL) return hit.value;

  const version = await resolveDataVersion();
  const text = await fetchText(
    `${DATA_HOST}/${version.path}/stats/all/${file}`,
    "application/json",
    20000,
  );
  const value = { data: JSON.parse(text), dataDate: version.dataDate };
  rankingCache.set(type, { value, at: Date.now() });
  return value;
}

/** 拉取海克斯稀有度概率统计，10 分钟内复用缓存 */
async function fetchAugmentRarity() {
  if (rarityCache && Date.now() - rarityCache.at < CACHE_TTL) return rarityCache.value;

  const version = await resolveDataVersion();
  const text = await fetchText(
    `${DATA_HOST}/${version.path}/stats/all/augment-rarity.json`,
    "application/json",
    20000,
  );
  const value = {
    data: JSON.parse(text),
    dataDate: version.dataDate,
    version: version.path.match(/\d+\.\d+/)?.[0] || "",
  };
  rarityCache = { value, at: Date.now() };
  return value;
}

/** 拉取组合榜单（海克斯协同、英雄搭档与克制），10 分钟内复用缓存 */
async function fetchFunStats() {
  if (funCache && Date.now() - funCache.at < CACHE_TTL) return funCache.value;

  const version = await resolveDataVersion();
  const text = await fetchText(
    `${DATA_HOST}/${version.path}/stats/all/fun-stats.json`,
    "application/json",
    20000,
  );
  const value = {
    data: JSON.parse(text),
    dataDate: version.dataDate,
    version: version.path.match(/\d+\.\d+/)?.[0] || "",
  };
  funCache = { value, at: Date.now() };
  return value;
}

/** 拉取单个英雄的推荐出装与海克斯，30 分钟内复用缓存 */
async function fetchChampionDetail(id) {
  const hit = detailCache.get(id);
  if (hit && Date.now() - hit.at < RANKING_TTL) return hit.value;

  const version = await resolveDataVersion();
  const text = await fetchText(
    `${DATA_HOST}/${version.path}/stats/all/champion-details/${id}.json`,
    "application/json",
    20000,
  );
  const value = JSON.parse(text);
  detailCache.set(id, { value, at: Date.now() });
  return value;
}

/** 拉取英雄职业与英雄名册资源，6 小时内复用缓存 */
async function fetchChampionRoster() {
  if (rosterCache && Date.now() - rosterCache.at < VERSION_TTL) return rosterCache.value;

  const version = await resolveDataVersion();
  if (!version.resourcePath) throw new Error("未能解析资源版本");
  const base = `${DATA_HOST}/${version.resourcePath}/zh-CN/resources`;
  const [rolesText, championsText] = await Promise.all([
    fetchText(`${base}/roles.json`, "application/json", 20000),
    fetchText(`${base}/champions.json`, "application/json", 20000),
  ]);
  const roleMap = JSON.parse(rolesText);
  const championMap = JSON.parse(championsText);
  const value = {
    dataDate: version.dataDate,
    version: version.path.match(/\d+\.\d+/)?.[0] || "",
    roles: CHAMPION_ROLE_ORDER.filter((key) => roleMap[key]).map((key) => ({
      key,
      name: roleMap[key].name,
      icon: `${DATA_HOST}/${roleMap[key].icon}`,
    })),
    champions: Object.entries(championMap)
      .map(([id, item]) => ({
        id: Number(id),
        name: item.name,
        title: item.title,
        icon: `${DATA_HOST}/${item.icon}`,
        roles: item.roles ?? [],
      }))
      .sort((a, b) => a.id - b.id),
  };
  rosterCache = { value, at: Date.now() };
  return value;
}

/* ---------- 音乐坞：多音源搜索、试听代理与歌词 ---------- */

const MUSIC_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MUSIC_SEARCH_LIMIT = 10;
const MUSIC_SEARCH_TIMEOUT = 9000;
const MUSIC_STREAM_TIMEOUT = 10000;
const MUSIC_URL_TTL = 10 * 60 * 1000;
const MUSIC_SOURCES = [
  {
    key: "qq",
    name: "QQ 音乐",
    short: "QQ音乐",
    accent: "#31c27c",
    note: "优先呈现原唱与正式发行版本，播放时优先匹配无损 FLAC 音源",
  },
  {
    key: "netease",
    name: "网易云音乐",
    short: "网易云",
    accent: "#e05252",
    note: "官方公开搜索与歌词接口，播放时优先无损 FLAC，自动回退其他可用源",
  },
  {
    key: "kuwo",
    name: "酷我音乐",
    short: "酷我",
    accent: "#f0a03c",
    note: "按歌名与歌手精准匹配原曲，优先无损 FLAC，依次降级 320K / 192K / 128K",
  },
];
const MUSIC_SOURCE_KEYS = MUSIC_SOURCES.map((item) => item.key);
const KUWO_OIAPI = "https://oiapi.net/api/Kuwo";
const KUWO_COVER_PATTERN =
  /(伴奏|ktv|翻唱|cover|纯音乐|钢琴|小提琴|大提琴|吉他|弦乐|器乐|演奏|remix|dj|铃声|片段|女声版|男声版|童声|治愈版|深情版|原唱)/i;
const musicUrlCache = new Map();
// 记录搜索结果里的歌名与歌手，播放时用于匹配可用的公开音源
const musicTrackMeta = new Map();

/** 清洗标题里的 HTML 标签与实体 */
function cleanMusicText(value, fallback = "") {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\\&/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text || fallback;
}

/** 曲名匹配用：去掉空白与常见标点，避免不同音源写法差异导致匹配失败 */
function normalizeMusicText(value) {
  return cleanMusicText(value)
    .toLowerCase()
    .replace(/[\s\-_·.,，。!！?？()（）[\]【】'"]+/g, "");
}

/** 去掉括号说明与副标题，得到用于匹配的核心歌名 */
function baseMusicTitle(title) {
  return cleanMusicText(title)
    .replace(/[（(【\[][\s\S]*?[）)】\]]/g, "")
    .replace(/\s*[-—–].*$/, "");
}

function musicTitleMatches(expected, actual) {
  const left = normalizeMusicText(baseMusicTitle(expected));
  const right = normalizeMusicText(baseMusicTitle(actual));
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

function musicArtistMatches(expectedArtists, actualSinger) {
  const singer = normalizeMusicText(actualSinger);
  if (!expectedArtists?.length) return true;
  return expectedArtists.some((name) => {
    const artist = normalizeMusicText(name);
    return Boolean(artist) && (singer.includes(artist) || artist.includes(singer));
  });
}

/** 按关键词与曲名/歌手的匹配度打分，避免搜索接口把无关歌曲排在前面 */
function musicRelevanceScore(title, artists, keyword) {
  const keywordNorm = normalizeMusicText(keyword);
  const tokens = keyword
    .split(/\s+/)
    .map((token) => normalizeMusicText(token))
    .filter(Boolean);
  const titleNorm = normalizeMusicText(title);
  const baseNorm = normalizeMusicText(baseMusicTitle(title));
  const artistNorm = artists.map((name) => normalizeMusicText(name)).join(" ");
  let score = 0;
  if (keywordNorm && (titleNorm === keywordNorm || baseNorm === keywordNorm)) score += 60;
  for (const token of tokens) {
    if (titleNorm.includes(token)) score += 20;
    if (artistNorm.includes(token)) score += 12;
  }
  return score;
}

/** 搜索词本身不是伴奏/翻唱类关键词时，过滤掉明显的非原唱版本 */
function shouldFilterCoverTitle(keyword, title) {
  return !KUWO_COVER_PATTERN.test(keyword) && KUWO_COVER_PATTERN.test(title);
}

/** 音源通用请求：统一 UA 与超时，避免单个音源卡住整页 */
async function musicFetch(url, options = {}, timeout = MUSIC_SEARCH_TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, {
      redirect: "follow",
      ...options,
      headers: {
        "user-agent": MUSIC_USER_AGENT,
        accept: "application/json,text/plain,*/*",
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function toHttpsUrl(url) {
  return url ? String(url).replace(/^http:\/\//i, "https://") : "";
}

function makeMusicTrack(source, sourceId, data) {
  const uid = `${source}:${sourceId}`;
  const track = {
    uid,
    source,
    sourceId,
    title: cleanMusicText(data.title, "未知曲目"),
    artists: data.artists?.length ? data.artists : ["未知艺术家"],
    album: cleanMusicText(data.album),
    duration: Math.max(0, Math.round(Number(data.duration) || 0)),
    cover: toHttpsUrl(data.cover),
    qualities: data.qualities?.length ? data.qualities : ["音频"],
  };
  musicTrackMeta.set(uid, {
    title: track.title,
    artists: track.artists,
    duration: track.duration,
  });
  if (musicTrackMeta.size > 2000) musicTrackMeta.delete(musicTrackMeta.keys().next().value);
  return track;
}

/** 从 oiapi 酷我接口查询一首可播放歌曲，返回带直链的曲目信息 */
async function fetchKuwoOiapi(keyword, page = 1, br = 5) {
  const url = `${KUWO_OIAPI}?msg=${encodeURIComponent(keyword)}&n=${page}&br=${br}`;
  const res = await musicFetch(url);
  if (!res.ok) throw new Error(`酷我解析失败（HTTP ${res.status}）`);
  const payload = await res.json();
  if (payload?.code !== 1 || !payload?.data) return null;
  const data = payload.data;
  const urlInMessage = String(payload.message || "").match(/音乐链接：(\S+)/)?.[1];
  const audioUrl = data.url || urlInMessage || "";
  const title = cleanMusicText(data.song || "");
  if (!audioUrl || !title) return null;
  return {
    id: String(data.rid || "").replace(/^MUSIC_/, ""),
    title,
    artists: cleanMusicText(data.singer || "")
      .split(/[、,，/&]+/)
      .map((item) => item.trim())
      .filter(Boolean),
    album: cleanMusicText(data.album || ""),
    duration: Number(data.time || 0),
    cover: data.picture || "",
    url: audioUrl,
    // 解析接口会返回该曲目可选音质列表，据此判断是否具备无损 FLAC
    lossless:
      Array.isArray(data.types) &&
      data.types.some((item) => String(item?.format || "").toLowerCase() === "flac"),
  };
}

async function searchNetease(keyword, limit, page = 1) {
  const offset = (page - 1) * limit;
  const res = await musicFetch("https://music.163.com/api/cloudsearch/pc", {
    method: "POST",
    headers: {
      referer: "https://music.163.com/",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      s: keyword,
      type: "1",
      limit: String(limit),
      offset: String(offset),
    }),
  });
  if (!res.ok) throw new Error(`网易云搜索失败（HTTP ${res.status}）`);
  const payload = await res.json();
  const total = Number(payload.result?.songCount || 0);
  // 页码超出网易云总结果数时直接返回空页，避免接口忽略 offset 造成重复数据
  if (total && offset >= total) return { tracks: [], hasMore: false };
  const songs = (payload.result?.songs ?? []).filter((song) => song?.id);
  const tracks = songs
    .map((song, index) => {
      const title = cleanMusicText(song.name);
      const artists = (song.ar ?? []).map((item) => item.name).filter(Boolean);
      return { song, title, artists, index };
    })
    .filter(({ title }) => !shouldFilterCoverTitle(keyword, title))
    .sort(
      (a, b) =>
        musicRelevanceScore(b.title, b.artists, keyword) -
          musicRelevanceScore(a.title, a.artists, keyword) || a.index - b.index,
    )
    .map(({ song, title, artists }) => {
      const maxbr = Number(song.privilege?.maxbr || 0);
      const qualities =
        maxbr >= 999000 ? ["无损", "320K"] : maxbr >= 320000 ? ["320K", "128K"] : ["128K"];
      const cover = song.al?.picUrl ? `${song.al.picUrl}?param=300y300` : "";
      return makeMusicTrack("netease", String(song.id), {
        title,
        artists,
        album: song.al?.name,
        duration: Number(song.dt || 0) / 1000,
        cover,
        qualities,
      });
    });
  return {
    tracks,
    hasMore: songs.length >= limit && (total ? page * limit < total : true),
  };
}

async function searchQQ(keyword, limit, page = 1) {
  const url = new URL("https://c.y.qq.com/soso/fcgi-bin/client_search_cp");
  const params = {
    w: keyword,
    format: "json",
    p: String(page),
    n: String(limit),
    cr: "1",
    new_json: "1",
  };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const res = await musicFetch(url, {
    headers: { referer: "https://y.qq.com/", "user-agent": MUSIC_USER_AGENT },
  });
  if (!res.ok) throw new Error(`QQ 音乐搜索失败（HTTP ${res.status}）`);
  const payload = await res.json();
  const list = (payload?.data?.song?.list ?? []).filter((song) => song?.mid);
  const total = Number(payload?.data?.song?.totalnum || 0);
  const tracks = list
    .map((song, index) => {
      const title = cleanMusicText(song.name || song.title);
      const artists = (song.singer ?? []).map((item) => item.name).filter(Boolean);
      return { song, title, artists, index };
    })
    .filter(({ title }) => !shouldFilterCoverTitle(keyword, title))
    .sort(
      (a, b) =>
        musicRelevanceScore(b.title, b.artists, keyword) -
          musicRelevanceScore(a.title, a.artists, keyword) || a.index - b.index,
    )
    .slice(0, limit)
    .map(({ song, title, artists }) =>
      makeMusicTrack("qq", String(song.mid), {
        title,
        artists,
        album: song.album?.name,
        duration: song.interval,
        cover: song.album?.mid
          ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${song.album.mid}.jpg`
          : "",
        qualities: ["无损", "320K"],
      }),
    );
  return {
    tracks,
    hasMore: list.length >= limit && (total ? page * limit < total : true),
  };
}

async function searchKuwo(keyword, limit, page = 1) {
  // 酷我解析接口每页只返回一首，最多支持到第 7 页，只在第一页一次性取满
  if (page > 1) return { tracks: [], hasMore: false };
  const settled = await Promise.allSettled(
    [1, 2, 3, 4, 5, 6, 7].map((item) => fetchKuwoOiapi(keyword, item, 5)),
  );
  const tracks = [];
  const seen = new Set();
  settled.forEach((result, index) => {
    if (result.status !== "fulfilled" || !result.value) return;
    const item = result.value;
    // 首条保留最匹配结果，后续结果过滤明显的伴奏/翻唱/改编版本
    if (index > 0 && shouldFilterCoverTitle(keyword, item.title)) return;
    const key = item.id || `${item.title}-${item.artists.join("/")}`;
    if (seen.has(key)) return;
    seen.add(key);
    tracks.push(
      makeMusicTrack("kuwo", item.id || key, {
        title: item.title,
        artists: item.artists,
        album: item.album,
        duration: item.duration,
        cover: item.cover,
        qualities: item.lossless ? ["无损", "320K"] : ["320K", "128K"],
      }),
    );
  });
  if (!tracks.length) throw new Error("酷我没有找到可播放的歌曲");
  return { tracks: tracks.slice(0, limit), hasMore: false };
}

const MUSIC_SEARCHERS = {
  qq: searchQQ,
  netease: searchNetease,
  kuwo: searchKuwo,
};

async function searchMusic(keyword, page = 1, sourceKey = "") {
  const started = Date.now();
  const sources = sourceKey
    ? MUSIC_SOURCES.filter((source) => source.key === sourceKey)
    : MUSIC_SOURCES;
  const results = await Promise.all(
    sources.map(async (source) => {
      const sourceStarted = Date.now();
      try {
        const { tracks, hasMore } = await MUSIC_SEARCHERS[source.key](
          keyword,
          MUSIC_SEARCH_LIMIT,
          page,
        );
        return {
          ...source,
          tracks,
          count: tracks.length,
          hasMore,
          ms: Date.now() - sourceStarted,
          error: "",
        };
      } catch (err) {
        const timeout = err?.name === "AbortError";
        return {
          ...source,
          tracks: [],
          count: 0,
          hasMore: false,
          ms: Date.now() - sourceStarted,
          error: timeout ? "请求超时" : err?.message || "搜索失败",
        };
      }
    }),
  );
  return {
    keyword,
    page,
    results,
    total: results.reduce((sum, item) => sum + item.count, 0),
    ms: Date.now() - started,
  };
}

function getMusicTrackMeta(source, sourceId) {
  return musicTrackMeta.get(`${source}:${sourceId}`) || null;
}

/** 探测音频直链是否真的可播放，避免缓存里拿到已过期的签名地址 */
async function isPlayableAudioUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      headers: { "user-agent": MUSIC_USER_AGENT, accept: "*/*", range: "bytes=0-1" },
      redirect: "follow",
      signal: controller.signal,
    });
    const type = (res.headers.get("content-type") || "").toLowerCase();
    const playableType =
      !type || type.startsWith("audio/") || type.includes("octet-stream");
    if (res.body) res.body.cancel().catch(() => {});
    return res.ok && playableType;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** 按歌名与歌手在酷我公开解析接口里寻找匹配且可播放的原曲 */
async function resolveKuwoByMeta(meta) {
  if (!meta?.title) return null;
  const artists = meta.artists?.filter((name) => name && name !== "未知艺术家") ?? [];
  const lead = artists[0] || "";
  const base = baseMusicTitle(meta.title);
  const queries = [...new Set([`${meta.title} ${lead}`.trim(), `${base} ${lead}`.trim(), base])]
    .filter(Boolean);
  for (const query of queries) {
    // 8 / 9 优先取无损 FLAC，失败后依次降级 320K MP3、192K OGG、128K MP3
    for (const br of [8, 9, 5, 2, 7]) {
      try {
        const item = await fetchKuwoOiapi(query, 1, br);
        if (!item) continue;
        const singer = item.artists.join("/");
        if (
          !musicTitleMatches(meta.title, item.title) ||
          !musicArtistMatches(artists, singer)
        ) {
          break;
        }
        if (await isPlayableAudioUrl(item.url)) return item.url;
      } catch {
        // 尝试下一个音质或关键词
      }
    }
  }
  return null;
}

/** 直接调用网易云播放地址接口，取不到可播放直链时返回 null */
async function resolveNeteaseDirect(id) {
  const res = await musicFetch(
    "https://music.163.com/api/song/enhance/player/url/v1",
    {
      method: "POST",
      headers: {
        referer: "https://music.163.com/",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ ids: `[${id}]`, level: "exhigh", encodeType: "mp3" }),
    },
    MUSIC_STREAM_TIMEOUT,
  );
  if (!res.ok) return null;
  const payload = await res.json().catch(() => null);
  return payload?.data?.[0]?.url || null;
}

/** 非网易云歌曲按标题与歌手匹配网易云可播放直链 */
async function resolveNeteaseByMeta(meta) {
  if (!meta?.title) return null;
  try {
    const { tracks: songs } = await searchNetease(
      `${baseMusicTitle(meta.title)} ${meta.artists?.[0] || ""}`.trim(),
      5,
    );
    const hit = songs.find(
      (song) =>
        musicTitleMatches(meta.title, song.title) &&
        musicArtistMatches(meta.artists, song.artists.join("/")),
    );
    if (!hit) return null;
    return await resolveNeteaseDirect(hit.sourceId);
  } catch {
    return null;
  }
}

async function resolveQQAudio(sourceId) {
  const meta = getMusicTrackMeta("qq", sourceId);
  if (!meta) throw new Error("请重新搜索后再播放");
  const kuwoUrl = await resolveKuwoByMeta(meta);
  if (kuwoUrl) return { url: kuwoUrl, headers: {} };
  const neteaseUrl = await resolveNeteaseByMeta(meta);
  if (neteaseUrl) return { url: neteaseUrl, headers: { referer: "https://music.163.com/" } };
  throw new Error("这首暂时没有可播放的公开试听音源");
}

async function resolveNeteaseAudio(sourceId) {
  const meta = getMusicTrackMeta("netease", sourceId);
  // 优先匹配酷我公开无损 FLAC 音源，取不到时回退网易云自身公开试听地址
  if (meta) {
    const matched = await resolveKuwoByMeta(meta);
    if (matched) return { url: matched, headers: {} };
  }
  const direct = await resolveNeteaseDirect(String(sourceId));
  if (direct) return { url: direct, headers: { referer: "https://music.163.com/" } };
  throw new Error("网易云这首没有可播放的公开试听音源");
}

async function resolveKuwoAudio(sourceId) {
  const meta = getMusicTrackMeta("kuwo", sourceId);
  const matched = await resolveKuwoByMeta(meta);
  if (matched) return { url: matched, headers: {} };
  throw new Error("酷我暂时没有取到可播放的地址");
}

const MUSIC_RESOLVERS = {
  qq: resolveQQAudio,
  netease: resolveNeteaseAudio,
  kuwo: resolveKuwoAudio,
};

/** 缓存解析出的音频直链，减少拖动进度条时重复请求上游 */
async function resolveMusicAudio(source, sourceId) {
  const key = `${source}:${sourceId}`;
  const hit = musicUrlCache.get(key);
  if (hit && Date.now() - hit.at < MUSIC_URL_TTL) return hit.value;
  const value = await MUSIC_RESOLVERS[source](sourceId);
  musicUrlCache.set(key, { value, at: Date.now() });
  if (musicUrlCache.size > 800) musicUrlCache.delete(musicUrlCache.keys().next().value);
  return value;
}

async function fetchNeteaseLyrics(id) {
  const res = await musicFetch(
    `https://music.163.com/api/song/lyric?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`,
    { headers: { referer: "https://music.163.com/" } },
  );
  if (!res.ok) return null;
  const payload = await res.json();
  const lrc = String(payload?.lrc?.lyric ?? "").replace(/\r/g, "");
  const translated = String(payload?.tlyric?.lyric ?? "").replace(/\r/g, "");
  return lrc.trim() ? { lrc, translated, source: "网易云音乐" } : null;
}

async function fetchKuwoLyrics(sourceId) {
  const res = await musicFetch(
    `https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(sourceId)}`,
    { headers: { referer: `https://m.kuwo.cn/yinyue/${sourceId}` } },
  );
  if (!res.ok) return null;
  const payload = await res.json();
  const lines = payload?.data?.lrclist ?? [];
  const rendered = [];
  for (const line of lines) {
    const seconds = Number(line?.time);
    if (!Number.isFinite(seconds)) continue;
    const minutes = Math.floor(seconds / 60);
    const sec = (seconds - minutes * 60).toFixed(2).padStart(5, "0");
    const text = String(line?.lineLyric ?? line?.line ?? "").trim();
    rendered.push(`[${String(minutes).padStart(2, "0")}:${sec}]${text}`);
  }
  const lrc = rendered.join("\n");
  return lrc.trim() ? { lrc, translated: "", source: "酷我音乐" } : null;
}

async function fetchQQLyrics(songmid) {
  const url = new URL("https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg");
  url.searchParams.set("songmid", String(songmid));
  url.searchParams.set("format", "json");
  url.searchParams.set("nobase64", "1");
  url.searchParams.set("g_tk", "5381");
  const res = await musicFetch(url, { headers: { referer: "https://y.qq.com/" } });
  if (!res.ok) return null;
  const payload = await res.json().catch(() => null);
  const decode = (value) =>
    String(value ?? "")
      .replace(/\r/g, "")
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ");
  const lrc = decode(payload?.lyric);
  const translated = decode(payload?.trans);
  return lrc.trim() ? { lrc, translated, source: "QQ音乐" } : null;
}

/** 非网易云音源没有歌词时，用标题与时长去网易云匹配 */
async function matchNeteaseLyrics(title, artist, duration) {
  if (!title) return null;
  let songs = [];
  try {
    songs = (await searchNetease(`${title} ${artist || ""}`.trim(), 4)).tracks;
  } catch {
    return null;
  }
  const target = normalizeMusicText(title);
  for (const song of songs) {
    if (normalizeMusicText(song.title) !== target) continue;
    if (duration && song.duration && Math.abs(duration - song.duration) > 8) continue;
    const lyrics = await fetchNeteaseLyrics(song.sourceId).catch(() => null);
    if (lyrics) return lyrics;
  }
  return null;
}

/** 试听代理：转发 Range 请求并保持流式响应，避免浏览器直接跨域访问音源 */
async function handleMusicStream(req, res, url) {
  const uid = (url.searchParams.get("uid") || "").trim();
  const separator = uid.indexOf(":");
  const source = separator > 0 ? uid.slice(0, separator) : "";
  const sourceId = separator > 0 ? uid.slice(separator + 1) : "";
  if (!MUSIC_SOURCE_KEYS.includes(source) || !sourceId) {
    return sendJson(res, 400, { error: "缺少合法的歌曲标识" });
  }

  let target;
  try {
    target = await resolveMusicAudio(source, sourceId);
  } catch (err) {
    const timeout = err?.name === "AbortError";
    return sendJson(res, timeout ? 504 : 502, {
      error: timeout ? "音源解析超时" : err?.message || "暂时没有取到可播放的地址",
    });
  }

  const controller = new AbortController();
  let upstream;
  try {
    const headers = {
      "user-agent": MUSIC_USER_AGENT,
      accept: "*/*",
      ...(target.headers || {}),
    };
    if (req.headers.range) headers.range = req.headers.range;
    upstream = await fetch(target.url, { headers, redirect: "follow", signal: controller.signal });
  } catch (err) {
    const timeout = err?.name === "AbortError";
    return sendJson(res, timeout ? 504 : 502, {
      error: timeout ? "音源连接超时" : "音源暂时无法连接",
    });
  }

  const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
  const playable =
    contentType.startsWith("audio/") ||
    contentType.includes("octet-stream") ||
    contentType.includes("mpegurl");
  if (!upstream.ok || (contentType && !playable) || !upstream.body) {
    controller.abort();
    return sendJson(res, 502, { error: "这首歌暂时没有公开试听音源" });
  }

  const headers = {
    "content-type": upstream.headers.get("content-type") || "audio/mpeg",
    "cache-control": "no-store",
    "accept-ranges": upstream.headers.get("accept-ranges") || "bytes",
  };
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers["content-length"] = contentLength;
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers["content-range"] = contentRange;

  res.writeHead(upstream.status === 206 ? 206 : 200, headers);
  if (req.method === "HEAD") {
    controller.abort();
    return res.end();
  }

  const stream = Readable.fromWeb(upstream.body);
  res.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
      stream.destroy();
    }
  });
  stream.on("error", () => {
    if (!res.headersSent) sendJson(res, 502, { error: "音频流传输失败" });
    else res.destroy();
  });
  stream.pipe(res);
}

/** 解析静态文件路径，阻止越权访问 public 目录之外的文件 */
function resolveStatic(pathname) {
  const relative = decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = normalize(join(PUBLIC_DIR, relative));
  if (!filePath.startsWith(PUBLIC_DIR.endsWith(sep) ? PUBLIC_DIR : PUBLIC_DIR + sep)) return null;
  return filePath;
}

async function sendFile(res, filePath) {
  try {
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-store" : "public, max-age=300",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
}

/* ---------- 主页：一言与天气代理 ---------- */

const WEATHER_TTL = 10 * 60 * 1000;
const weatherCache = new Map();

const WEATHER_TEXT = {
  0: "晴",
  1: "少云",
  2: "多云",
  3: "阴",
  45: "雾",
  48: "雾凇",
  51: "小毛毛雨",
  53: "毛毛雨",
  55: "大毛毛雨",
  56: "冻毛毛雨",
  57: "强冻毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  66: "冻雨",
  67: "强冻雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  77: "米雪",
  80: "阵雨",
  81: "强阵雨",
  82: "暴雨",
  85: "阵雪",
  86: "强阵雪",
  95: "雷阵雨",
  96: "雷阵雨伴冰雹",
  99: "强雷阵雨伴冰雹",
};
const WIND_DIRECTIONS = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
// 蒲福风力等级对应的风速上限（km/h）
const WIND_POWER_LIMITS = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];

/** 服务端代理一言接口，避免浏览器跨域与直连不稳定的问题 */
async function fetchHitokoto() {
  const text = await fetchText("https://v1.hitokoto.cn/?encode=json", "application/json", 5000);
  const payload = JSON.parse(text);
  if (!payload.hitokoto) throw new Error("一言返回为空");
  return { text: payload.hitokoto, from: payload.from || "" };
}

/** 取出访问者 IP：优先使用代理链透传的真实客户端地址 */
function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim();
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) return realIp.trim();
  return req.socket.remoteAddress || "";
}

function isPublicIp(ip) {
  if (!ip) return false;
  const value = ip.replace(/^::ffff:/, "");
  if (value === "::1" || value.startsWith("127.") || value.startsWith("10.")) return false;
  if (value.startsWith("192.168.") || value.startsWith("169.254.")) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(value)) return false;
  if (value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80")) return false;
  return true;
}

function getWindDirection(degrees) {
  return WIND_DIRECTIONS[Math.round(degrees / 45) % 8];
}

function getWindPower(speed) {
  const index = WIND_POWER_LIMITS.findIndex((limit) => speed < limit);
  return index === -1 ? 12 : index;
}

/** 拉取 Open-Meteo 实时天气并整理成前端展示字段 */
async function fetchForecast(latitude, longitude) {
  const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
  weatherUrl.searchParams.set("latitude", String(latitude));
  weatherUrl.searchParams.set("longitude", String(longitude));
  weatherUrl.searchParams.set("current", "temperature_2m,weather_code,wind_speed_10m,wind_direction_10m");
  weatherUrl.searchParams.set("timezone", "auto");
  const weatherRes = await fetch(weatherUrl, { signal: AbortSignal.timeout(6000) });
  const current = (await weatherRes.json()).current;
  return {
    text: WEATHER_TEXT[current.weather_code] ?? "未知",
    temperature: Math.round(current.temperature_2m),
    windDirection: getWindDirection(current.wind_direction_10m),
    windPower: getWindPower(current.wind_speed_10m),
  };
}

/** 逆地理编码：优先 BigDataCloud（区县名称完整），部署环境访问不到时改用 Photon */
async function reverseGeocode(latitude, longitude) {
  try {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      localityLanguage: "zh-CN",
    });
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?${params.toString()}`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (res.ok) {
      const place = await res.json();
      if (place.city) {
        const city =
          place.locality && place.locality !== place.city ? `${place.city} ${place.locality}` : place.city;
        return city;
      }
    }
  } catch {
    // 部分部署环境无法访问 BigDataCloud，继续尝试备用服务
  }

  const res = await fetch(
    `https://photon.komoot.io/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&limit=1`,
    { signal: AbortSignal.timeout(6000) },
  );
  if (!res.ok) throw new Error("逆地理编码失败");
  const props = (await res.json()).features?.[0]?.properties;
  const city = props?.city || props?.county;
  if (!city) throw new Error("逆地理编码失败");
  const district = props.district || props.county;
  return district && district !== city ? `${city} ${district}` : city;
}

/** 通过 pconline 查询更准确的 IP 归属地（ip-api 对国内部分 IP 只能定位到省会） */
async function fetchIpCity(ip) {
  const res = await fetch(
    `https://whois.pconline.com.cn/ipJson.jsp?ip=${encodeURIComponent(ip)}&json=true`,
    { signal: AbortSignal.timeout(5000) },
  );
  if (!res.ok) throw new Error("IP 归属地查询失败");
  const place = JSON.parse(new TextDecoder("gbk").decode(await res.arrayBuffer()));
  if (!place.city) throw new Error("IP 归属地查询失败");
  return place.region && place.region !== place.city ? `${place.city} ${place.region}` : place.city;
}

/**
 * 实时天气：优先使用浏览器定位传来的经纬度（精确到区县），
 * 没有坐标时按访问者 IP 定位兜底
 */
async function fetchWeatherForRequest(req, searchParams) {
  const latParam = searchParams.get("lat");
  const lonParam = searchParams.get("lon");
  const hasCoords = latParam !== null && lonParam !== null;
  const latitude = Number(latParam);
  const longitude = Number(lonParam);
  if (hasCoords && !(Number.isFinite(latitude) && Number.isFinite(longitude))) {
    throw new Error("坐标无效");
  }

  const clientIp = getClientIp(req);
  const ip = !hasCoords && isPublicIp(clientIp) ? clientIp : "";
  const cacheKey = hasCoords ? `geo:${latitude.toFixed(2)},${longitude.toFixed(2)}` : `ip:${ip || "server"}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.at < WEATHER_TTL) return cached.data;

  let data;
  if (hasCoords) {
    const [forecast, city] = await Promise.all([
      fetchForecast(latitude, longitude),
      reverseGeocode(latitude, longitude),
    ]);
    data = { city, ...forecast };
  } else {
    const geoUrl = `http://ip-api.com/json/${ip ? encodeURIComponent(ip) : ""}?lang=zh-CN&fields=status,city,lat,lon`;
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
    const geo = await geoRes.json();
    if (geo.status !== "success" || !geo.city) throw new Error("定位失败");
    const [forecast, ipCity] = await Promise.all([
      fetchForecast(geo.lat, geo.lon),
      fetchIpCity(ip).catch(() => geo.city),
    ]);
    data = { city: ipCity, ...forecast };
  }

  weatherCache.set(cacheKey, { at: Date.now(), data });
  return data;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true });
  }

  if (url.pathname === "/api/hitokoto") {
    try {
      return sendJson(res, 200, await fetchHitokoto());
    } catch {
      return sendJson(res, 502, { error: "一言服务暂时不可用" });
    }
  }

  if (url.pathname === "/api/weather") {
    try {
      return sendJson(res, 200, await fetchWeatherForRequest(req, url.searchParams));
    } catch {
      return sendJson(res, 502, { error: "天气服务暂时不可用" });
    }
  }

  if (url.pathname === "/api/music/search") {
    const keyword = (url.searchParams.get("q") || "").trim().slice(0, 60);
    if (!keyword) return sendJson(res, 400, { error: "请输入要搜索的歌曲或歌手" });
    const pageValue = Number.parseInt(url.searchParams.get("page") || "1", 10);
    const page = Number.isFinite(pageValue) ? Math.min(100, Math.max(1, pageValue)) : 1;
    const sourceKey = (url.searchParams.get("source") || "").trim();
    if (sourceKey && !MUSIC_SOURCES.some((source) => source.key === sourceKey)) {
      return sendJson(res, 400, { error: "不支持的音源" });
    }
    try {
      return sendJson(res, 200, await searchMusic(keyword, page, sourceKey));
    } catch {
      return sendJson(res, 502, { error: "音乐搜索服务暂时不可用" });
    }
  }

  if (url.pathname === "/api/music/stream") {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "请求方法不支持" });
    }
    return handleMusicStream(req, res, url);
  }

  if (url.pathname === "/api/music/lyrics") {
    const uid = (url.searchParams.get("uid") || "").trim();
    const separator = uid.indexOf(":");
    const source = separator > 0 ? uid.slice(0, separator) : "";
    const sourceId = separator > 0 ? uid.slice(separator + 1) : "";
    if (!MUSIC_SOURCE_KEYS.includes(source) || !sourceId) {
      return sendJson(res, 400, { error: "缺少合法的歌曲标识" });
    }
    const title = (url.searchParams.get("title") || "").trim().slice(0, 120);
    const artist = (url.searchParams.get("artist") || "").trim().slice(0, 80);
    const duration = Number(url.searchParams.get("duration") || 0);
    try {
      let lyrics = null;
      if (source === "netease") lyrics = await fetchNeteaseLyrics(sourceId);
      else if (source === "kuwo") lyrics = await fetchKuwoLyrics(sourceId);
      else if (source === "qq") lyrics = await fetchQQLyrics(sourceId);
      let matched = false;
      if (!lyrics && source !== "netease") {
        lyrics = await matchNeteaseLyrics(title, artist, duration);
        matched = Boolean(lyrics);
      }
      return sendJson(res, 200, {
        lrc: lyrics?.lrc || "",
        translated: lyrics?.translated || "",
        source: lyrics?.source || "",
        matched,
      });
    } catch {
      return sendJson(res, 200, { lrc: "", translated: "", source: "", matched: false });
    }
  }

  if (url.pathname === "/api/player") {
    const gameName = (url.searchParams.get("gameName") || "").trim();
    const tagLine = (url.searchParams.get("tagLine") || "").trim();
    if (!gameName || !tagLine) {
      return sendJson(res, 400, { error: "缺少 gameName 或 tagLine 参数" });
    }
    try {
      const { status, body } = await fetchPlayer(gameName, tagLine);
      return sendJson(res, status, body);
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "上游数据服务响应超时" : "上游数据服务暂时不可用",
      });
    }
  }

  const rankMatch = url.pathname.match(/^\/api\/rankings\/(champion|augment|item)$/);
  if (rankMatch) {
    try {
      // refresh=1 时跳过本实例缓存，避免上游回填期间一直返回旧数据
      if (url.searchParams.get("refresh") === "1") rankingCache.delete(rankMatch[1]);
      return sendJson(res, 200, await fetchRanking(rankMatch[1]));
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "排行数据响应超时" : "排行数据暂时不可用",
      });
    }
  }

  if (url.pathname === "/api/champion-roster") {
    try {
      if (url.searchParams.get("refresh") === "1") rosterCache = null;
      return sendJson(res, 200, await fetchChampionRoster());
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "英雄资源响应超时" : "英雄职业数据暂时不可用",
      });
    }
  }

  if (url.pathname === "/api/augment-rarity") {
    try {
      if (url.searchParams.get("refresh") === "1") rarityCache = null;
      return sendJson(res, 200, await fetchAugmentRarity());
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "概率数据响应超时" : "概率数据暂时不可用",
      });
    }
  }

  if (url.pathname === "/api/fun-stats") {
    try {
      if (url.searchParams.get("refresh") === "1") funCache = null;
      return sendJson(res, 200, await fetchFunStats());
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "组合榜单响应超时" : "组合榜单暂时不可用",
      });
    }
  }

  if (url.pathname === "/api/champion-detail") {
    const id = (url.searchParams.get("id") || "").trim();
    if (!/^\d+$/.test(id)) return sendJson(res, 400, { error: "缺少合法的英雄 id" });
    try {
      return sendJson(res, 200, await fetchChampionDetail(id));
    } catch (err) {
      const timeout = err?.name === "AbortError";
      return sendJson(res, timeout ? 504 : 502, {
        error: timeout ? "推荐数据响应超时" : "推荐数据暂时不可用",
      });
    }
  }

  const staticPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = resolveStatic(staticPath);
  if (!filePath) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    return res.end("Forbidden");
  }
  return sendFile(res, filePath);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Haidou rating server listening on 0.0.0.0:${PORT}`);
});
