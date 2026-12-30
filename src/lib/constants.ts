/* 站点通用常量与枚举标签 */

export const RARITY_LABEL: Record<string, string> = {
  prismatic: "棱彩",
  gold: "黄金",
  silver: "白银",
};

/** 样本低于该值时提示统计不稳定 */
export const LOW_SAMPLE = 200;

export const PAGE_SIZE = 40;
export const MAX_RECENT = 8;
export const RECENT_KEY = "haidou:recent";
/** 首次进入首页默认展示的账号 */
export const DEFAULT_PLAYER = { gameName: "广岛怎么全是熟人", tagLine: "28495" };

export const TIERS = ["S", "A", "B", "C", "D"];
export const RARITIES = ["prismatic", "gold", "silver"];
export const STAGES = ["1", "2", "3", "4"];
export const SLOTS = ["1", "2", "3", "4", "5", "6"];

export const ITEM_ROLES: [string, string][] = [
  ["Assassin", "刺客"],
  ["Fighter", "战士"],
  ["Mage", "法师"],
  ["Marksman", "射手"],
  ["Support", "辅助"],
  ["Tank", "坦克"],
];

export const ARCHETYPE_LABEL: Record<string, string> = {
  crit: "暴击输出",
  bruiser: "战士",
  on_hit: "攻击特效",
  ap: "法术",
  tank: "坦克",
  enchanter: "辅助",
  assassin: "刺客",
  marksman: "射手",
  support: "辅助",
};
