import { useLayoutEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, type TabItem } from "animal-island-ui";
import AugmentRarityPage from "./AugmentRarityPage";
import ChampionsPage from "./ChampionsPage";
import FunStatsPage from "./FunStatsPage";
import HomePage from "./HomePage";
import RankPage from "./RankPage";
import "../styles/arena.css";

const TAB_KEYS = ["search", "champions", "augments", "rarity", "fun", "items"] as const;
type ArenaTab = (typeof TAB_KEYS)[number];

function isArenaTab(value: string | null): value is ArenaTab {
  return value !== null && (TAB_KEYS as readonly string[]).includes(value);
}

/** 海克斯大乱斗聚合页：同类功能统一从主页单个入口进入，在页内用 tabs 切换 */
export default function ArenaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeKey: ArenaTab = isArenaTab(tabParam) ? tabParam : "search";

  const root = useRef<HTMLDivElement>(null);
  // 从首页快捷入口直接进入靠后的榜单时，窄屏导航也要露出当前项。
  useLayoutEffect(() => {
    const tab = root.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    const list = tab?.parentElement;
    if (!tab || !list || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  }, [activeKey]);

  const handleChange = (key: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", key);
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0 });
  };

  const items: TabItem[] = [
    { key: "search", label: "查分", children: <HomePage /> },
    { key: "champions", label: "英雄排行", children: <ChampionsPage /> },
    { key: "augments", label: "海克斯排行", children: <RankPage key="augments" type="augments" /> },
    { key: "rarity", label: "海克斯概率", children: <AugmentRarityPage /> },
    { key: "fun", label: "趣味榜单", children: <FunStatsPage /> },
    { key: "items", label: "装备排行", children: <RankPage key="items" type="items" /> },
  ];

  return (
    <div className="arena-page" ref={root}>
      <Tabs
        className="arena-tabs"
        items={items}
        activeKey={activeKey}
        onChange={handleChange}
        aria-label="海克斯大乱斗功能"
      />
    </div>
  );
}
