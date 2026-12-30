import type { MusicSourceMeta } from "../api/types";

/** 三个音源的展示信息：从本地收藏/歌单点歌时用来还原播放器样式 */
const SOURCE_META_FALLBACK: Record<string, MusicSourceMeta> = {
  qq: { key: "qq", name: "QQ 音乐", short: "QQ音乐", accent: "#31c27c", note: "" },
  netease: { key: "netease", name: "网易云音乐", short: "网易云", accent: "#e05252", note: "" },
  kuwo: { key: "kuwo", name: "酷我音乐", short: "酷我", accent: "#f0a03c", note: "" },
};

/** 取歌曲所属音源的展示信息，优先用搜索结果里的实时元信息 */
export function resolveMusicSourceMeta(
  sourceKey: string,
  sources: Record<string, { meta: MusicSourceMeta }>,
): MusicSourceMeta {
  const matched = Object.values(sources).find((view) => view.meta.key === sourceKey);
  if (matched) return matched.meta;
  return (
    SOURCE_META_FALLBACK[sourceKey] ?? {
      key: sourceKey,
      name: sourceKey,
      short: sourceKey,
      accent: "#19c8b9",
      note: "",
    }
  );
}

/** 秒数转 mm:ss，用于歌曲时长与播放进度展示 */
export function formatMusicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
