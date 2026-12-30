/* 展示层格式化工具，统一放在这里避免各组件重复实现 */

type MaybeNumber = number | undefined;

const isNum = (value: MaybeNumber): value is number =>
  value !== undefined && Number.isFinite(value);

/** 百分比展示，入参已是 0-100 的数值 */
export const pct = (value: MaybeNumber): string => (isNum(value) ? `${value.toFixed(1)}%` : "—");

/** 带符号百分比，用于收益、涨跌展示 */
export const signedPct = (value: MaybeNumber): string =>
  isNum(value) ? `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%` : "—";

export const num1 = (value: MaybeNumber): string => (isNum(value) ? value.toFixed(1) : "—");

export const num2 = (value: MaybeNumber): string => (isNum(value) ? value.toFixed(2) : "—");

/** 大数字压缩为「万」，与旧站一致 */
export const formatNumber = (value: MaybeNumber): string => {
  if (!isNum(value)) return "—";
  return value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(value);
};

export const formatDuration = (seconds: MaybeNumber): string => {
  if (!isNum(seconds)) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

export const timeAgo = (iso: string | undefined): string => {
  if (!iso) return "—";
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "—";
  const diff = Date.now() - time;
  if (diff < 60e3) return "刚刚";
  if (diff < 3600e3) return `${Math.floor(diff / 60e3)} 分钟前`;
  if (diff < 86400e3) return `${Math.floor(diff / 3600e3)} 小时前`;
  if (diff < 7 * 86400e3) return `${Math.floor(diff / 86400e3)} 天前`;
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

/** 解析「昵称#编号」，格式不合法返回 null */
export const parseRiotId = (raw: string): { gameName: string; tagLine: string } | null => {
  const value = raw.trim();
  const index = value.lastIndexOf("#");
  if (index <= 0) return null;
  const gameName = value.slice(0, index).trim();
  const tagLine = value.slice(index + 1).trim();
  return gameName && tagLine ? { gameName, tagLine } : null;
};

/** 收益率：该方案胜率相对英雄整体胜率的提升 */
export const gainOf = (rate: MaybeNumber, base: MaybeNumber): number =>
  isNum(rate) && isNum(base) ? rate - base : NaN;
