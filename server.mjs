import { createServer } from "node:http";
import {
  constants as cryptoConstants,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  createPublicKey,
  publicEncrypt,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { decompress as decompressZstd } from "./zstd.mjs";

// 本地密钥放在 .env.local（已忽略提交），加载后再读取 process.env
const LOCAL_ENV_FILE = fileURLToPath(new URL("./.env.local", import.meta.url));
if (existsSync(LOCAL_ENV_FILE)) {
  for (const line of readFileSync(LOCAL_ENV_FILE, "utf8").split(/\r?\n/)) {
    const matched = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (matched && process.env[matched[1]] === undefined) process.env[matched[1]] = matched[2];
  }
}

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

/* ---------- 奇瑞账号短信登录 ---------- */

const CHERY_AUTH_BASE = "https://uaa2c.chery.cn";
const CHERY_APP_VERSION = "3.7.4";
const CHERY_APP_VERSION_CODE = "26052101";
// App 请求体密钥来自 chery-cloud-sdk 的公开协议参数，不是账号或车辆凭据
const CHERY_BODY_KEY = Buffer.from("vVfnp9ozfDQyonMKuqgZUWjtdV+7PtBqtMCwJqz2HKQ=", "base64");
const CHERY_SLIDER = { appkey: "FFFF0000000001824788", scene: "nc_register_h5" };
// 车辆接口：BFF 负责车辆列表与 SDK token，NTSP / DTSP 各自承载车况与权限
const CHERY_BFF_BASE = "https://mobile-consumer-sapp.chery.cn";
const CHERY_NTSP_BASE = "https://app-lioncloud.mychery.com";
const CHERY_NTSP_SECRET = process.env.CHERY_NTSP_SECRET ?? "";
const CHERY_DTSP_BASE = "https://cloudrivechery.mychery.com";
const CHERY_DTSP_APP_ID = "356309228802482809";
const CHERY_DTSP_SECRET = process.env.CHERY_DTSP_SECRET ?? "";
const CHERY_STSP_BASE = "https://jetour.mychery.com:86";
const CHERY_STSP_APP_ID = "202559382883084599";
const CHERY_STSP_SECRET = process.env.CHERY_STSP_SECRET ?? "";
const CHERY_STSP_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAup00Mu+ZQfjkDt44y6+MGvsbziyVOFF608hTSZtDRefLF35ghotxhZCqUfO39GBbmQtCUJt1qBAgsO8docZ2j1TV9o+3DmTcU0tetb5yDnuvBkDwbJ42UPfVA6F6Vn4I3k7QQoEl+PWJ+BhFYFckaqej2nD89ASOHKuT4EE6iSmpsSSTYpSQBp83SEgUJPoC2GhZ51YHm7Cv9AqwuIS6Af+L4tF8pKu9QvWjCpVxeG/nMzfGFXGVuV6odV1a1/CcJ9wG6M7e8W5AIoaWXa0Ua7i8ea/6u8G3S9sZ9PUBaMjkoZLtu52C6D1wSfzixJJYmHoLajG9A9nYel26RcttXwIDAQAB";
const CHERY_STSP_ROUTES = {
  auth: "/app-vehicle/v1/appKey/sdkAuth",
  state: "/app-vehicle/v2/appVehicle/queryVehStatusEV",
  permissions: "/app-vehicle/v1/appVehicle/getVehFuns",
  control: "/app-vehicle/v1/appVehicle/remoteControl",
  result: "/app-vehicle/v1/appVehicle/remote/result",
};
const CHERY_BRAND = "chery";
const AUTH_COOKIE = "hd_auth";
const SESSION_COOKIE = "hd_session";
// 内存之外再保留一份加密登录凭证，实例重启后无需重新登录
const AUTH_TTL = 30 * 24 * 60 * 60 * 1000;
const COOKIE_MAX_AGE = Math.floor(AUTH_TTL / 1000);
const SESSION_KEY = createHash("sha256")
  .update(process.env.SESSION_SECRET || `haidou-session:${CHERY_STSP_SECRET}`)
  .digest();
const SMS_COOLDOWN = 60 * 1000;

/** 已登录会话只保存在内存里，服务重启后需要重新登录 */
const authSessions = new Map();
/** 手机号维度的短信冷却，避免连续点击重复下发 */
const smsCooldowns = new Map();

/** 上游业务错误，message 直接展示给用户，code 用于前端识别滑块失效 */
class CheryAuthError extends Error {
  constructor(message, code = "") {
    super(message);
    this.code = code;
  }
}

/** 奇瑞 App 请求体：16 字节 IV + AES-256-CBC，整体 base64 后把 '+' 换成 '-' */
function encryptCheryPayload(text) {
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", CHERY_BODY_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, encrypted]).toString("base64").replace(/\+/g, "-");
}

/** 调用奇瑞接口：查询串与请求体都走 App 加密，不记录 token 与验证码 */
async function cheryEncryptedRequest(base, path, { method = "POST", query = "", body, accessToken } = {}) {
  const params = accessToken ? `access_token=${accessToken}&terminal=3` : "terminal=3";
  const encryptParam = encodeURIComponent(encryptCheryPayload(query ? `${params}&${query}` : params));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(`${base}/${path}?encryptParam=${encryptParam}`, {
      method,
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        agent: "android",
        "request-channel": "app",
        appVersion: CHERY_APP_VERSION,
        appVersionCode: CHERY_APP_VERSION_CODE,
        encryptFlag: "true",
      },
      body: body === undefined ? undefined : encryptCheryPayload(JSON.stringify(body)),
      signal: controller.signal,
    });
    const payload = await res.json().catch(() => null);
    if (!payload) throw new Error("奇瑞服务返回了无法解析的内容");
    if (String(payload.status) !== "200") {
      throw new CheryAuthError(
        payload.message || "奇瑞服务暂时不可用",
        payload.error || String(payload.status),
      );
    }
    return payload.data;
  } finally {
    clearTimeout(timer);
  }
}

/** 账号服务走 auth_base，不带访问令牌 */
function cheryAuthRequest(path, body) {
  return cheryEncryptedRequest(CHERY_AUTH_BASE, path, { body });
}

/** 读取 POST JSON，限制体积，避免异常请求占用内存 */
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024) throw new Error("请求体过大");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function readCookie(req, name) {
  const raw = req.headers.cookie;
  if (!raw) return "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function maskPhone(phone) {
  return `${phone.slice(0, 3)}****${phone.slice(7)}`;
}

/** 登录凭证压缩后加密，写进 HttpOnly cookie，服务重启后仍可恢复 */
function sealSession(session) {
  const payload = {
    phone: session.phone,
    createdAt: session.createdAt,
    app: session.app,
    deviceId: session.deviceId,
  };
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", SESSION_KEY, iv);
  const data = Buffer.concat([
    cipher.update(gzipSync(Buffer.from(JSON.stringify(payload), "utf8"))),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

function openSession(value) {
  const raw = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", SESSION_KEY, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
  return JSON.parse(gunzipSync(plain).toString("utf8"));
}

/** 一次响应可能写入多个 cookie，统一追加而不是覆盖 set-cookie */
function appendCookie(res, cookie) {
  const current = res.getHeader("set-cookie");
  const list = Array.isArray(current) ? current : current ? [String(current)] : [];
  list.push(cookie);
  res.setHeader("set-cookie", list);
}

function persistSession(res, session) {
  const value = sealSession(session);
  appendCookie(
    res,
    `${SESSION_COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`,
  );
}

function clearSessionCookies(res) {
  appendCookie(res, `${AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  appendCookie(res, `${SESSION_COOKIE}=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** 记录当前请求的 response，token 刷新后把新凭证写回 cookie */
function bindSession(session, res) {
  session.res = res;
  res.on("close", () => {
    if (session.res === res) session.res = null;
  });
}

/** 取出当前会话：优先内存，未命中时用加密 cookie 重建，过期则清理 */
function resolveSession(req, res) {
  const sid = readCookie(req, AUTH_COOKIE);
  const session = sid ? authSessions.get(sid) : null;
  if (session) {
    if (Date.now() - session.createdAt > AUTH_TTL) {
      authSessions.delete(sid);
      return null;
    }
    bindSession(session, res);
    return session;
  }

  const sealed = readCookie(req, SESSION_COOKIE);
  if (!sealed) return null;

  let restored;
  try {
    restored = openSession(sealed);
  } catch {
    return null;
  }
  if (!restored?.phone || !restored.app?.accessToken) return null;
  if (Date.now() - Number(restored.createdAt) > AUTH_TTL) return null;

  const nextSid = randomBytes(24).toString("hex");
  const next = { ...restored, sdk: null, stsp: null };
  authSessions.set(nextSid, next);
  appendCookie(
    res,
    `${AUTH_COOKIE}=${nextSid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`,
  );
  bindSession(next, res);
  return next;
}

function sendAuthError(res, err) {
  if (err?.name === "AbortError") {
    return sendJson(res, 504, { error: "奇瑞账号服务响应超时，请稍后重试" });
  }
  if (err instanceof CheryAuthError) {
    if (err.code === "AUTH_REQUIRED" || err.code === "AUTH_EXPIRED") {
      return sendJson(res, 401, { error: err.message, code: err.code });
    }
    if (err.code === "slide.verify.failed") {
      return sendJson(res, 400, {
        error: "滑块验证未通过，请重新完成验证后再试",
        code: err.code,
      });
    }
    return sendJson(res, 400, { error: err.message, code: err.code });
  }
  return sendJson(res, 502, { error: "奇瑞账号服务暂时不可用，请稍后重试" });
}

/* ---------- 车辆数据（BFF / NTSP / DTSP） ---------- */

/** token 过期时间可能是秒、毫秒时间戳或 ISO 字符串 */
function isExpired(value) {
  if (!value) return false;
  let stamp = Number(value);
  if (!Number.isFinite(stamp)) {
    const parsed = Date.parse(String(value).replace("Z", "+00:00"));
    if (!Number.isFinite(parsed)) return false;
    stamp = parsed / 1000;
  } else if (stamp > 1e11) {
    stamp /= 1000;
  }
  return stamp <= Date.now() / 1000 + 30;
}

/** 刷新 App 访问令牌，失败则判定登录已过期 */
async function refreshAppToken(session) {
  const refreshToken = session.app?.refreshToken;
  if (!refreshToken) throw new CheryAuthError("登录已过期，请重新登录", "AUTH_EXPIRED");

  const data = await cheryAuthRequest("api/v1/uaa/oauth/refresh-token", {
    client_id: "bigapp",
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  if (!data?.accessToken) throw new CheryAuthError("登录已过期，请重新登录", "AUTH_EXPIRED");

  const next = { ...session.app, ...data };
  // 刷新响应没有新过期时间时，旧过期时间已经失效
  if (data.expireAt === undefined || data.expireAt === null) delete next.expireAt;
  session.app = next;
  // 刷新后的凭证同步写回，避免重启后仍使用已轮换的旧 token
  if (session.res) persistSession(session.res, session);
  return session.app;
}

async function ensureAppToken(session) {
  if (!session.app?.accessToken) throw new CheryAuthError("请先登录", "AUTH_REQUIRED");
  if (isExpired(session.app.expireAt)) await refreshAppToken(session);
}

/** 带令牌的 BFF 请求，401 时刷新令牌并重试一次 */
async function cheryAppRequest(session, path, options = {}) {
  await ensureAppToken(session);
  const request = () =>
    cheryEncryptedRequest(CHERY_BFF_BASE, path, {
      ...options,
      accessToken: session.app.accessToken,
    });

  try {
    return await request();
  } catch (err) {
    if (err instanceof CheryAuthError && err.code === "401") {
      await refreshAppToken(session);
      return request();
    }
    throw err;
  }
}

/** 交换车联网 SDK token；奇瑞侧可能要求先完成设备验证 */
async function ensureSdkToken(session) {
  const sdk = session.sdk;
  if (sdk?.sdk_token && sdk.userId && !isExpired(sdk.sdk_token_expire)) return sdk;

  const data = await cheryAppRequest(
    session,
    "web/chery/car-service/v2/car-appsdk/getTspSdkToken",
    { body: { phone: session.phone } },
  );
  if (!data?.sdk_token || !data?.userId) {
    throw new CheryAuthError("当前账号需要进一步设备验证，暂时无法读取车辆", "SDK_VERIFY");
  }

  session.sdk = data;
  return data;
}

function randomAlnum(length) {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = randomBytes(length);
  let value = "";
  for (let index = 0; index < length; index += 1) value += alphabet[bytes[index] % 62];
  return value;
}

/** NTSP 签名参数拼接：对象递归展开，数组元素直接相连 */
function canonicalBody(value) {
  let text = "";
  for (const key of Object.keys(value).sort()) {
    const item = value[key];
    if (Array.isArray(item)) {
      text += `${key}=`;
      for (const entry of item) {
        if (entry && typeof entry === "object") {
          text += canonicalBody(entry);
          if (text.endsWith("&")) text = text.slice(0, -1);
        } else {
          text += String(entry);
        }
      }
      text += "&";
    } else if (item && typeof item === "object") {
      text += `${key}=${canonicalBody(item)}&`;
    } else {
      text += `${key}=${String(item)}&`;
    }
  }
  return text;
}

/** NTSP 签名：参数按 key 排序拼接后加 secret、nonce、时间戳与品牌 */
function signNtsp(body, secret, nonce, timestamp) {
  const canonical = `${canonicalBody(body)}secretKey=${secret}&nonce=${nonce}&timestamp=${timestamp}&x-App-Id=${CHERY_BRAND}`;
  return createHmac("sha256", secret).update(canonical).digest("base64").toUpperCase();
}

async function ntspRequest(session, path, body, acceptedCodes = ["000000"]) {
  const sdk = await ensureSdkToken(session);
  const timestamp = String(Date.now());
  const nonce = randomAlnum(32);
  const res = await fetch(`${CHERY_NTSP_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      userId: String(sdk.userId),
      Authorization: sdk.sdk_token,
      "x-App-Id": CHERY_BRAND,
      "x-App-Sys": "Android",
      "x-App-Sys-Version": "33",
      "x-Mobile-Model": "Pixel 5",
      timestamp,
      nonce,
      sign: signNtsp(body, CHERY_NTSP_SECRET, nonce, timestamp),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const payload = await res.json().catch(() => null);
  if (!payload) throw new Error("车况服务返回了无法解析的内容");
  if (!acceptedCodes.includes(String(payload.code))) {
    throw new CheryAuthError(
      payload.message || payload.msg || payload.description || "车况服务暂时不可用",
      String(payload.code),
    );
  }
  if (typeof payload.body !== "string") return payload.body;
  return payload.body.trim() ? JSON.parse(payload.body) : null;
}

/** DTSP 信封：字段排序拼接后做 SHA-256 签名 */
function buildDtspEnvelope(body) {
  const envelope = {
    appId: CHERY_DTSP_APP_ID,
    data: JSON.stringify(body),
    requestId: randomAlnum(32),
    version: "0100",
  };
  const canonical = `${Object.keys(envelope)
    .sort()
    .map((key) => `${key}=${envelope[key]}&`)
    .join("")}secretKey=${CHERY_DTSP_SECRET}`;
  envelope.sign = createHash("sha256").update(canonical).digest("base64").toUpperCase();
  return envelope;
}

async function dtspRequest(session, path, body) {
  const sdk = await ensureSdkToken(session);
  const res = await fetch(`${CHERY_DTSP_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      userId: String(sdk.dtspUserId),
      access_token: sdk.sdk_token,
      timestamp: String(Date.now()),
      nonce: randomAlnum(32),
    },
    body: JSON.stringify(buildDtspEnvelope(body)),
    signal: AbortSignal.timeout(20000),
  });
  const payload = await res.json().catch(() => null);
  if (!payload) throw new Error("车况服务返回了无法解析的内容");
  if (String(payload.resultCode) !== "200") {
    throw new CheryAuthError(
      payload.resultMessage || payload.resultMsg || "车况服务暂时不可用",
      String(payload.resultCode),
    );
  }
  const data = payload.data;
  if (typeof data !== "string") return data;
  return data.trim() ? JSON.parse(data) : null;
}

/* ---------- STSP：RSA 首包 + AES-ECB 会话 ---------- */

const stspPublicKey = createPublicKey({
  key: Buffer.from(CHERY_STSP_PUBLIC_KEY, "base64"),
  format: "der",
  type: "spki",
});
const STSP_JWK = stspPublicKey.export({ format: "jwk" });
const STSP_MODULUS = BigInt(`0x${Buffer.from(STSP_JWK.n, "base64url").toString("hex")}`);
const STSP_EXPONENT = BigInt(`0x${Buffer.from(STSP_JWK.e, "base64url").toString("hex")}`);
const STSP_BLOCK_SIZE = Math.ceil(STSP_MODULUS.toString(16).length / 2);

function modPow(base, exponent, modulus) {
  let result = 1n;
  let factor = base % modulus;
  let power = exponent;
  while (power > 0n) {
    if (power & 1n) result = (result * factor) % modulus;
    power >>= 1n;
    factor = (factor * factor) % modulus;
  }
  return result;
}

/** 用公钥解出服务端以 PKCS#1 填充写回的响应块 */
function stspRsaResponse(raw) {
  if (!raw.length || raw.length % STSP_BLOCK_SIZE !== 0) {
    throw new CheryAuthError("STSP 响应长度异常", "PROTOCOL");
  }

  const chunks = [];
  for (let offset = 0; offset < raw.length; offset += STSP_BLOCK_SIZE) {
    const blockNumber = BigInt(`0x${raw.subarray(offset, offset + STSP_BLOCK_SIZE).toString("hex")}`);
    if (blockNumber >= STSP_MODULUS) throw new CheryAuthError("STSP 响应块非法", "PROTOCOL");

    const hex = modPow(blockNumber, STSP_EXPONENT, STSP_MODULUS)
      .toString(16)
      .padStart(STSP_BLOCK_SIZE * 2, "0");
    const block = Buffer.from(hex, "hex");
    let end = 2;
    while (end < block.length && block[end] === 0xff) end += 1;
    if (block[0] !== 0 || block[1] !== 1 || end < 10 || block[end] !== 0) {
      throw new CheryAuthError("STSP 响应填充非法", "PROTOCOL");
    }
    chunks.push(block.subarray(end + 1));
  }
  return Buffer.concat(chunks);
}

function stspDerivedKey(value) {
  return Buffer.from(createHash("md5").update(value).digest("hex").slice(8, 24), "utf8");
}

function stspEncryptAes(raw, key) {
  const cipher = createCipheriv("aes-128-ecb", key, null);
  return Buffer.concat([cipher.update(raw), cipher.final()]);
}

function stspDecryptAes(raw, key) {
  const decipher = createDecipheriv("aes-128-ecb", key, null);
  return Buffer.concat([decipher.update(raw), decipher.final()]);
}

function stspTransationId() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const bytes = randomBytes(8);
  let suffix = "";
  for (const byte of bytes) suffix += String(byte % 10);
  return `${CHERY_STSP_APP_ID}${stamp}${suffix}`;
}

function buildStspEnvelope(route, body, encrypted) {
  const envelope = {
    apiCode: route,
    appId: CHERY_STSP_APP_ID,
    body: JSON.stringify(body),
    randomstr: randomBytes(16).toString("hex"),
    transationid: stspTransationId(),
    timestamp: String(Date.now()),
  };
  const canonical = `${Object.keys(envelope)
    .sort()
    .map((key) => `${key}=${String(envelope[key]).trim()}&`)
    .join("")}secretKey=${CHERY_STSP_SECRET}`;
  envelope.sign = createHash("sha256").update(canonical).digest("base64").toUpperCase();
  envelope.body = encrypted.toString("base64");
  return envelope;
}

async function stspRawRequest(sdk, route, body, aesKey) {
  const raw = Buffer.from(JSON.stringify(body), "utf8");
  const encrypted = aesKey
    ? stspEncryptAes(raw, aesKey)
    : publicEncrypt(
        { key: stspPublicKey, padding: cryptoConstants.RSA_PKCS1_PADDING },
        raw,
      );

  const res = await fetch(`${CHERY_STSP_BASE}${route}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Access_token: sdk.sdk_token,
      channelCode: CHERY_BRAND,
      channel_code: CHERY_BRAND,
      "X-BIZ-BRAND": CHERY_BRAND,
    },
    body: JSON.stringify(buildStspEnvelope(route, body, encrypted)),
    signal: AbortSignal.timeout(20000),
  });
  const payload = await res.json().catch(() => null);
  if (!payload) throw new Error("STSP 服务返回了无法解析的内容");
  if (payload.status !== "SUCCEED" || String(payload.errorCode) !== "200") {
    const message = [payload.errorMessage, payload.extMessage].filter(Boolean).join("；");
    throw new CheryAuthError(message || "STSP 服务暂时不可用", String(payload.errorCode));
  }
  if (payload.apiCode && payload.apiCode !== route) {
    throw new CheryAuthError("STSP 响应路径不匹配", "PROTOCOL");
  }

  const encoded = Buffer.from(String(payload.body ?? "").replace(/\s/g, ""), "base64");
  const plain = aesKey ? stspDecryptAes(encoded, aesKey) : stspRsaResponse(encoded);
  return JSON.parse(plain.toString("utf8"));
}

/** 首次读取前用 RSA 包换取会话密钥，凭证与设备绑定 */
async function ensureStspAuth(session, sdk) {
  if (!sdk.stspUserId) {
    throw new CheryAuthError("当前账号缺少 STSP 身份，暂时无法读取车辆", "SDK_VERIFY");
  }
  const binding = `${sdk.sdk_token}|${sdk.stspUserId}|${session.deviceId}`;
  if (session.stsp?.binding === binding) return session.stsp;

  const auth = await stspRawRequest(sdk, CHERY_STSP_ROUTES.auth, {
    userId: sdk.stspUserId,
    phoneSn: session.deviceId,
    osType: "ANDROID",
    osVersion: "33",
    deviceToken: "",
  });
  if (!auth?.aesKey || !auth?.userId) {
    throw new CheryAuthError("STSP 鉴权未返回会话密钥", "PROTOCOL");
  }
  session.stsp = { binding, auth };
  return session.stsp;
}

async function stspRead(session, route, vin, extra = {}) {
  const sdk = await ensureSdkToken(session);
  const stsp = await ensureStspAuth(session, sdk);
  return stspRawRequest(
    sdk,
    route,
    { ...extra, userId: stsp.auth.userId, vin },
    stspDerivedKey(stsp.auth.aesKey),
  );
}

/** 与 SDK normalize_state 保持一致：STSP 门锁 1 锁 / 2 解锁，统一成 0 / 1 */
function normalizeStspState(raw) {
  const out = { ...raw };
  for (const [from, to] of [
    ["soc", "electricitySurplus"],
    ["electricEnduranceMileage", "electricitymileage"],
    ["latitude", "lat"],
    ["longitude", "lon"],
  ]) {
    if (from in out) out[to] = out[from];
  }
  delete out.latitude;
  delete out.longitude;

  if ("doorLock" in out) {
    out.stspRawDoorLock = raw.doorLock;
    out.doorLock = { "1": "0", "2": "1" }[String(raw.doorLock)] ?? "0xFFFF";
  }
  if ("trunkDoor" in out) {
    out.stspRawTrunkDoor = raw.trunkDoor;
    out.trunkDoor = { "2": "0", "1": "1" }[String(raw.trunkDoor)] ?? "0xFFFF";
  }
  return out;
}

async function fetchVehicles(session) {
  const data = await cheryAppRequest(session, "web/chery/car-service/v2/car-manage/list", {
    method: "GET",
    query: "mergeAuthFlag=1",
  });
  if (!Array.isArray(data)) throw new CheryAuthError("车辆列表格式异常", "PROTOCOL");
  session.cars = data;
  return data;
}

const STATE_PATHS = {
  "0": "/asd/v1/rt/data",
  "1": "/cheryAppData/vehicleRealtimeData/getVehicleConditionData",
};

const PERMISSION_PATHS = {
  "0": "/asd/v1/baseData/vehicle/permissions",
  "1": "/cheryAppData/baseData/vehicle/permissionList",
};

function assertProtocol(platform) {
  if (!["0", "1", "2"].includes(platform)) {
    throw new CheryAuthError("未知的车辆协议", "PROTOCOL");
  }
}

/** 车况：去掉 VIN 与经纬度后再返回给前端 */
async function readVehicleState(session, car) {
  const platform = String(car.platform);
  assertProtocol(platform);

  if (platform === "2") {
    const normalized = normalizeStspState(
      await stspRead(session, CHERY_STSP_ROUTES.state, car.vin),
    );
    if (normalized.vin !== car.vin) {
      throw new CheryAuthError("车况返回与所选车辆不匹配", "PROTOCOL");
    }
    const fields = { ...normalized };
    delete fields.vin;
    delete fields.lat;
    delete fields.lon;
    return { dataTime: normalized.time ?? "", fields };
  }

  const body =
    platform === "1"
      ? await dtspRequest(session, STATE_PATHS["1"], { vin: car.vin })
      : await ntspRequest(session, STATE_PATHS["0"], { vin: car.vin });

  if (!body || body.vin !== car.vin) {
    throw new CheryAuthError("车况返回与所选车辆不匹配", "PROTOCOL");
  }

  const fields = { ...body };
  delete fields.vin;
  delete fields.lat;
  delete fields.lon;
  return { dataTime: body.time ?? "", fields };
}

/** 权限列表里的 id 计数，返回 true/false/未知 */
function permissionListed(list, id) {
  const values = list.map((item) =>
    item && typeof item === "object" ? String(item.id ?? "").trim() : "",
  );
  const count = values.filter((value) => value === id).length;
  if (count === 1) return true;
  if (count > 1 || values.some((value) => value === "")) return null;
  return false;
}

/** 从权限列表推断动力形式与尾门/行程授权，规则与 SDK capabilities 一致 */
function buildVehicleProfile(car, list) {
  const powerCode = String(car.powerType ?? "");
  const powertrain = { "2": "hybrid", "3": "fuel" }[powerCode] ?? "unknown";
  const legacy = String(car.platform) === "0";
  const listedPerms = permissionListed(list, "207");
  const listedLegacy = permissionListed(list, "00717");

  const action = (id) => {
    const value = permissionListed(list, id);
    if (value === true) return true;
    if (value === false && legacy) return false;
    return null;
  };

  return {
    powertrain,
    powertrainCode: powerCode,
    tailgateListed:
      listedPerms === true || listedLegacy === true
        ? true
        : listedPerms === false && listedLegacy === false
          ? false
          : null,
    tailgateOpen: action("20701"),
    tailgateClose: action("20702"),
    trunkUnlock: action("20502"),
    tripView: action("105"),
    tripManage: action("40301"),
    tripSettings: action("40704"),
  };
}

async function readVehiclePermissions(session, car) {
  const platform = String(car.platform);
  assertProtocol(platform);

  if (platform === "2") {
    const body = await stspRead(session, CHERY_STSP_ROUTES.permissions, car.vin);
    const funs = Array.isArray(body?.funs) ? body.funs : [];
    const codes = funs.map((item) => item?.cmdCode);
    return {
      items: funs,
      profile: {
        powertrain: { "2": "hybrid", "3": "fuel" }[String(car.powerType)] ?? "unknown",
        powertrainCode: String(car.powerType ?? ""),
        tailgateListed: codes.includes("00717"),
        tailgateOpen: null,
        tailgateClose: null,
        trunkUnlock: null,
        tripView: null,
        tripManage: null,
        tripSettings: null,
      },
    };
  }

  const authTypes = String(car.autMethod ?? "")
    .split(",")
    .filter(Boolean)
    .map(Number);
  const body =
    platform === "1"
      ? await dtspRequest(session, PERMISSION_PATHS["1"], {
          vin: car.vin,
          vehicleTypeId: car.vehicleTypeId,
          appRoleTypeList: authTypes,
        })
      : await ntspRequest(session, PERMISSION_PATHS["0"], {
          vin: car.vin,
          vehicleTypeId: car.vehicleTypeId,
          authType: authTypes,
        });

  const list = Array.isArray(body) ? body : [];
  return { items: list, profile: buildVehicleProfile(car, list) };
}

/* ---------- 远程车控 ---------- */

/** 车控动作白名单，前端只提交动作与最小参数，路径由服务端决定 */
const CONTROL_ACTIONS = [
  "lock",
  "unlock",
  "window",
  "tailgate",
  "air",
  "findCar",
  "engine",
  "charge",
];

const NTSP_CONTROL_PATHS = {
  lock: "/asc/v1/vc/lockControl",
  unlock: "/asc/v1/vc/lockControl",
  window: "/asc/v1/vc/windowControl",
  tailgate: "/asc/v1/vc/tailgateControl",
  air: "/asc/v1/vc/airControl",
  findCar: "/asc/v1/vc/findCar",
  engine: "/asc/v1/vc/engineControl",
  charge: "/asc/v1/vc/chargeStartStopControl",
};

/** NTSP 开关类控制统一用字符串枚举 */
const NTSP_WINDOW_MODES = { close: "0", open: "1", vent: "2" };
const WINDOW_MODES = ["open", "close", "vent"];

/** 控制序号在同一进程内保持递增，避免同毫秒内重复 */
let lastControlSeq = 0;

/** 把前端提交整理成受控意图，越界参数直接拒绝 */
function parseControlIntent(body) {
  const action = String(body.action ?? "");
  if (!CONTROL_ACTIONS.includes(action)) {
    throw new CheryAuthError("不支持的车控动作", "INVALID");
  }

  const mode = String(body.mode ?? "");
  if (action === "window" && !WINDOW_MODES.includes(mode)) {
    throw new CheryAuthError("车窗模式不合法", "INVALID");
  }
  if (action === "tailgate" && !["open", "close"].includes(mode)) {
    throw new CheryAuthError("尾门模式不合法", "INVALID");
  }

  const temperature = Number(body.temperature ?? 24);
  if (action === "air" && (!Number.isInteger(temperature) || temperature < 16 || temperature > 32)) {
    throw new CheryAuthError("空调温度需为 16–32℃ 的整数", "INVALID");
  }

  // 空调与发动机的远程运行时长为固定的 15 分钟
  return { action, on: body.on === true, mode, temperature, minutes: 15 };
}

function ntspControlParams({ action, on, mode, temperature, minutes }) {
  switch (action) {
    case "lock":
      return { lockType: "0" };
    case "unlock":
      return { lockType: "1" };
    case "window":
      return { controlType: NTSP_WINDOW_MODES[mode] };
    case "tailgate":
      return { controlType: mode === "open" ? "1" : "0" };
    case "air":
      return on
        ? {
            airType: "0",
            airControlType: "1",
            temperature: String(temperature),
            times: String(minutes),
          }
        : { airType: "0", airControlType: "0" };
    case "findCar":
      return { controlType: 3 };
    case "engine":
      return on ? { controlType: "1", times: minutes } : { controlType: "0" };
    default:
      return { controlType: on ? "1" : "0" };
  }
}

/** DTSP 映射统一动作；充电启停没有对应子路径，直接拒绝 */
function dtspControlRequest({ action, on, mode, temperature, minutes }) {
  switch (action) {
    case "lock":
      return ["doorState", { lockType: "0" }];
    case "unlock":
      return ["doorState", { lockType: "1" }];
    case "window":
      return ["windowState", { windowState: { close: "0", open: "3", vent: "1" }[mode] }];
    case "tailgate":
      return ["liftgateOperateState", { liftgateOperateState: mode === "open" ? "1" : "0" }];
    case "air":
      return [
        "airState",
        on
          ? {
              airType: 0,
              airState: 1,
              airTemperature: String(temperature),
              airTime: String(minutes),
            }
          : { airType: 0, airState: 0 },
      ];
    case "findCar":
      return ["findCar", {}];
    case "engine":
      return [
        "engineState",
        on ? { engineState: "1", engineTime: minutes } : { engineState: "0" },
      ];
    default:
      throw new CheryAuthError("该车型暂不支持远程充电控制", "UNSUPPORTED");
  }
}

/** STSP 命令树保持协议枚举；空调开启需带主副驾温度 */
function stspControlCommand({ action, on, mode, temperature }) {
  switch (action) {
    case "lock":
      return { code: "Fortification", value: "0" };
    case "unlock":
      return { code: "Fortification", value: "1" };
    case "window":
      if (mode === "open") {
        return {
          code: "WinSkylight",
          extCmd: ["leftBackWindow", "rightBackWindow", "leftFrontWindow", "rightFrontWindow"].map(
            (code) => ({ code, value: 2 }),
          ),
        };
      }
      return { code: "WINDOW_ALL", value: mode === "vent" ? 1 : 2 };
    case "tailgate":
      return { code: "TRUNK_DOOR", value: mode === "open" ? 1 : 2 };
    case "air":
      return on
        ? {
            code: "AutoAirConditioner",
            value: 1,
            extCmd: ["mainAcTemperature", "viceAcTemperature"].map((code) => ({
              code,
              value: temperature,
            })),
          }
        : { code: "AutoAirConditioner", value: 0 };
    case "findCar":
      return { code: "FindCar", value: 2 };
    case "engine":
      return { code: "StartVehicle", value: on ? 1 : 2 };
    default:
      return { code: "CHARGE_TYPE", value: on ? 2 : 0 };
  }
}

/** 下发一次车控，返回回执轮询需要的序号；失败不自动重试 */
async function controlVehicle(session, car, intent) {
  const platform = String(car.platform);
  assertProtocol(platform);

  if (platform === "2") {
    const result = await stspRead(session, CHERY_STSP_ROUTES.control, car.vin, {
      modelCode: "KX65EV",
      pcode: "",
      command: stspControlCommand(intent),
    });
    const seq = typeof result?.sendId === "string" ? result.sendId : "";
    if (!seq || seq === "0") throw new CheryAuthError("车辆未返回控制序号", "PROTOCOL");
    return { seq, platform };
  }

  if (platform === "1") {
    const [suffix, wire] = dtspControlRequest(intent);
    const sdk = await ensureSdkToken(session);
    if (!sdk.dtspUserId) throw new CheryAuthError("当前账号缺少 DTSP 身份", "SDK_VERIFY");

    const result = await dtspRequest(
      session,
      `/cheryAppControl/vehicleRemoteControl/vehicleCommand/${suffix}`,
      { userId: String(sdk.dtspUserId), vin: car.vin, ...wire },
    );
    const seq = typeof result?.seq === "string" ? result.seq : "";
    if (!seq) throw new CheryAuthError("车辆未返回控制序号", "PROTOCOL");
    return { seq, platform };
  }

  lastControlSeq = Math.max(Date.now(), lastControlSeq + 1);
  const seq = `${car.vin}-${lastControlSeq}`;
  await ntspRequest(
    session,
    NTSP_CONTROL_PATHS[intent.action],
    { clientType: 1, seq, vin: car.vin, ...ntspControlParams(intent) },
    ["A00079"],
  );
  return { seq, platform };
}

function readNtspReceipt(body, seq, vin) {
  if (body === null || body === undefined || body === "") return { status: "pending" };
  if (typeof body !== "object") throw new CheryAuthError("车控回执格式异常", "PROTOCOL");

  const content = body.content;
  if (!content || typeof content !== "object" || content.serviceType === "5A02") {
    return { status: "pending" };
  }
  const data = content.data;
  if (!data || typeof data !== "object" || data.seq !== seq) return { status: "pending" };
  if (content.vin && content.vin !== vin) return { status: "pending" };

  const resultCode = String(data.result ?? "");
  if (["1", "3", "4", "6"].includes(resultCode)) {
    const reason = Array.isArray(data.reason) ? data.reason.join("；") : "";
    return { status: "failed", resultCode, message: reason, time: String(data.resultTime ?? "") };
  }
  if (resultCode === "5" || (resultCode === "2" && String(data.hasAsy) !== "1")) {
    return { status: "success", resultCode, time: String(data.resultTime ?? "") };
  }
  return { status: resultCode === "2" ? "intermediate" : "pending", resultCode };
}

function readDtspReceipt(body, seq, vin) {
  if (!body || typeof body !== "object" || body.seq !== seq || body.vin !== vin) {
    return { status: "pending" };
  }

  const resultCode = String(body.result ?? "");
  const message = typeof body.codeMsg === "string" ? body.codeMsg : "";
  if (!/^-?\d+$/.test(resultCode)) return { status: "pending" };
  if (Number(resultCode) !== 0) {
    return { status: "failed", resultCode, message, time: String(body.time ?? "") };
  }
  if (String(body.asyncLater) === "1" || String(body.num) === "0") {
    return { status: "intermediate", resultCode, message };
  }
  return { status: "success", resultCode, message, time: String(body.time ?? "") };
}

function readStspReceipt(body, seq, vin) {
  if (!body || typeof body !== "object" || String(body.sendId ?? "") !== seq) {
    return { status: "pending" };
  }
  if (body.vin !== undefined && String(body.vin) !== vin) return { status: "pending" };

  const resultCode = String(body.status ?? "");
  const message = String(body.failedReason ?? "").replace("Tbox上报：", "");
  const time = String(body.responseTime ?? "");
  if (["CMD_SUCCEED", "CMD_START_SUCCEED"].includes(resultCode)) {
    return { status: "success", resultCode, message, time };
  }
  if (resultCode === "CMD_PROCESSING") return { status: "pending", resultCode, message };
  return { status: "failed", resultCode, message, time };
}

/** 按车辆平台读取一次控制回执 */
async function readControlResult(session, car, seq) {
  const platform = String(car.platform);
  assertProtocol(platform);

  if (platform === "2") {
    const body = await stspRead(session, CHERY_STSP_ROUTES.result, car.vin, { sendId: seq });
    return readStspReceipt(body, seq, car.vin);
  }
  if (platform === "1") {
    const body = await dtspRequest(session, "/cheryAppControl/remoteResult/find", {
      vin: car.vin,
      seq,
    });
    return readDtspReceipt(body, seq, car.vin);
  }

  const body = await ntspRequest(session, "/asd/v1/vehicle/control/result", {
    vin: car.vin,
    seq,
  });
  return readNtspReceipt(body, seq, car.vin);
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

  if (url.pathname === "/api/auth/me") {
    const session = resolveSession(req, res);
    if (!session) return sendJson(res, 401, { error: "未登录" });
    return sendJson(res, 200, { phone: maskPhone(session.phone) });
  }

  if (url.pathname === "/api/auth/logout") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "请求方法不支持" });
    const sid = readCookie(req, AUTH_COOKIE);
    if (sid) authSessions.delete(sid);
    clearSessionCookies(res);
    return sendJson(res, 200, { ok: true });
  }

  if (url.pathname === "/api/auth/sms/send") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "请求方法不支持" });

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "请求格式不正确" });
    }

    const phone = String(body.phone ?? "").trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return sendJson(res, 400, { error: "请输入正确的手机号" });
    }

    const { ticket, randstr } = body.proof ?? {};
    if (typeof ticket !== "string" || !ticket || typeof randstr !== "string" || !randstr) {
      return sendJson(res, 400, { error: "请先完成滑块验证" });
    }

    const waitSeconds = Math.ceil(
      (SMS_COOLDOWN - (Date.now() - (smsCooldowns.get(phone) ?? 0))) / 1000,
    );
    if (waitSeconds > 0) {
      return sendJson(res, 429, {
        error: `请 ${waitSeconds} 秒后再获取验证码`,
        retryAfter: waitSeconds,
      });
    }

    try {
      await cheryAuthRequest("api/v1/common/mobile/sms", {
        mobile: phone,
        template: "register_verification_code",
        slideVerifyParam: { platform: 4, ticket, randstr, ...CHERY_SLIDER },
        version: CHERY_APP_VERSION,
      });
      smsCooldowns.set(phone, Date.now());
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendAuthError(res, err);
    }
  }

  if (url.pathname === "/api/auth/sms/login") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "请求方法不支持" });

    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "请求格式不正确" });
    }

    const phone = String(body.phone ?? "").trim();
    const code = String(body.code ?? "").trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return sendJson(res, 400, { error: "请输入正确的手机号" });
    }
    if (code.length < 4) {
      return sendJson(res, 400, { error: "请输入收到的短信验证码" });
    }

    try {
      // deviceId 同时用于短信登录与 STSP 设备绑定，整个会话保持一致
      const deviceId = randomUUID();
      const data = await cheryAuthRequest("api/v1/uaa/mobile/mobile-code-login", {
        mobile: phone,
        verificationCode: code,
        source: 20,
        deviceModel: "Google",
        deviceType: "android",
        deviceId,
      });
      if (!data?.accessToken) throw new Error("登录未返回有效凭证");

      const sid = randomBytes(24).toString("hex");
      const session = {
        phone,
        createdAt: Date.now(),
        app: data,
        sdk: null,
        deviceId,
      };
      authSessions.set(sid, session);
      appendCookie(
        res,
        `${AUTH_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`,
      );
      persistSession(res, session);
      return sendJson(res, 200, { ok: true, phone: maskPhone(phone) });
    } catch (err) {
      return sendAuthError(res, err);
    }
  }

  if (url.pathname === "/api/vehicles") {
    const session = resolveSession(req, res);
    if (!session) return sendJson(res, 401, { error: "未登录", code: "AUTH_REQUIRED" });

    try {
      const cars = await fetchVehicles(session);
      // 完整 VIN 不返回给前端，只保留后 6 位用于区分车辆
      return sendJson(res, 200, {
        vehicles: cars.map((car, index) => {
          const meta = { ...car };
          delete meta.vin;
          return {
            id: `v${index}`,
            vinSuffix: String(car.vin ?? "").slice(-6),
            platform: String(car.platform ?? ""),
            powerType: car.powerType ?? null,
            meta,
          };
        }),
      });
    } catch (err) {
      return sendAuthError(res, err);
    }
  }

  const vehicleMatch = url.pathname.match(/^\/api\/vehicles\/(v\d+)\/(state|permissions)$/);
  if (vehicleMatch) {
    const session = resolveSession(req, res);
    if (!session) return sendJson(res, 401, { error: "未登录", code: "AUTH_REQUIRED" });

    try {
      const cars = session.cars ?? (await fetchVehicles(session));
      const car = cars[Number(vehicleMatch[1].slice(1))];
      if (!car) return sendJson(res, 404, { error: "未找到该车辆" });

      const payload =
        vehicleMatch[2] === "state"
          ? await readVehicleState(session, car)
          : await readVehiclePermissions(session, car);
      return sendJson(res, 200, payload);
    } catch (err) {
      return sendAuthError(res, err);
    }
  }

  const controlMatch = url.pathname.match(/^\/api\/vehicles\/(v\d+)\/(control|result)$/);
  if (controlMatch) {
    const session = resolveSession(req, res);
    if (!session) return sendJson(res, 401, { error: "未登录", code: "AUTH_REQUIRED" });

    // 控制回执只读，车控下发必须是 POST，避免误触发
    if (controlMatch[2] === "result" && req.method !== "GET") {
      return sendJson(res, 405, { error: "请求方法不支持" });
    }
    if (controlMatch[2] === "control" && req.method !== "POST") {
      return sendJson(res, 405, { error: "请求方法不支持" });
    }

    try {
      const cars = session.cars ?? (await fetchVehicles(session));
      const car = cars[Number(controlMatch[1].slice(1))];
      if (!car) return sendJson(res, 404, { error: "未找到该车辆" });

      if (controlMatch[2] === "result") {
        const seq = String(url.searchParams.get("seq") ?? "").trim();
        if (!seq) return sendJson(res, 400, { error: "缺少控制序号" });
        return sendJson(res, 200, await readControlResult(session, car, seq));
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "请求格式不正确" });
      }

      const intent = parseControlIntent(body);
      const ticket = await controlVehicle(session, car, intent);
      return sendJson(res, 200, { ...ticket, action: intent.action });
    } catch (err) {
      if (err instanceof CheryAuthError) return sendAuthError(res, err);
      // 未收到上游确认时明确提示，不自动重发车控
      return sendJson(res, 502, {
        error: "车控请求可能已下发但未收到确认，请先刷新车况再操作",
        code: "UNCERTAIN",
      });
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
