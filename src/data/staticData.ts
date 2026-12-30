import { use } from "react";

/** 本地静态元数据：英雄、装备、海克斯、召唤师技能、技能图标 */
export interface StaticData {
  /** id → [称号, DataDragon key] */
  champions: Record<string, [string, string]>;
  /** id → [名称, 图片, 描述, 金币] */
  items: Record<string, [string, string, string, number]>;
  /** id → [名称, 图标路径, 稀有度, 描述] */
  augments: Record<string, [string, string, string, string]>;
  /** id → [名称, 图标] */
  aramChampions: Record<string, [string, string]>;
  /** id → [名称, 图标, 稀有度, 描述] */
  aramAugments: Record<string, [string, string, string, string]>;
  /** id → [名称, 图标, 价格] */
  aramItems: Record<string, [string, string, number]>;
  /** id → [名称, 图标, 说明] */
  aramSpells: Record<string, [string, string, string?]>;
  /** 英雄 id → 技能字母 → [名称, 图标, 说明] */
  aramSkills: Record<string, Record<string, [string, string, string?]>>;
}

const DATA_FILES = [
  "champions",
  "items",
  "augments",
  "aram-champions",
  "aram-augments",
  "aram-items",
  "aram-spells",
  "aram-skills",
] as const;

let cache: Promise<StaticData> | null = null;

async function load(): Promise<StaticData> {
  const base = import.meta.env.BASE_URL;
  const responses = await Promise.all(
    DATA_FILES.map((name) => fetch(`${base}data/${name}.json`).then((res) => res.json())),
  );
  const [
    champions,
    items,
    augments,
    aramChampions,
    aramAugments,
    aramItems,
    aramSpells,
    aramSkills,
  ] = responses;
  return {
    champions,
    items,
    augments,
    aramChampions,
    aramAugments,
    aramItems,
    aramSpells,
    aramSkills,
  };
}

/** 预加载静态元数据，供首屏加载动画等待 */
export function preloadStaticData(): Promise<StaticData> {
  cache ??= load();
  return cache;
}

/** 全局只请求一次，配合 React 的 use() 在 Suspense 中使用 */
export function useStaticData(): StaticData {
  return use(preloadStaticData());
}
