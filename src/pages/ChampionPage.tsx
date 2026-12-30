import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Card, NoData, Skeleton, Tabs } from "animal-island-ui";
import { fetchChampionDetail } from "../api/client";
import type { ChampionDetail } from "../api/types";
import { useReveal } from "../animations/gsap";
import ChampionAside from "../components/champion/ChampionAside";
import KpiGrid from "../components/champion/KpiGrid";
import AugmentsPanel from "../components/champion/panels/AugmentsPanel";
import PlaystylePanel from "../components/champion/panels/PlaystylePanel";
import BuildsPanel from "../components/champion/panels/BuildsPanel";
import ItemsPanel from "../components/champion/panels/ItemsPanel";
import CombosPanel from "../components/champion/panels/CombosPanel";

const detailCache = new Map<number, ChampionDetail>();

type ItemSource = "filtered" | "unfiltered";

export default function ChampionPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);

  const [detail, setDetail] = useState<ChampionDetail | null>(() => detailCache.get(id) ?? null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [tab, setTab] = useState("augments");
  const [augQuery, setAugQuery] = useState("");
  const [augRarity, setAugRarity] = useState("ALL");
  const [augStage, setAugStage] = useState("all");
  const [itemSource, setItemSource] = useState<ItemSource>("filtered");
  const [itemSlot, setItemSlot] = useState("all");

  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef, { deps: [detail] });

  useEffect(() => {
    if (!Number.isFinite(id) || id <= 0) {
      setError("英雄 id 不正确");
      return;
    }
    if (detail) return;

    const controller = new AbortController();
    setError("");
    fetchChampionDetail(id, controller.signal)
      .then((data) => {
        detailCache.set(id, data);
        setDetail(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "英雄数据暂时不可用");
      });

    return () => controller.abort();
  }, [id, detail, reloadKey]);

  const backLink = (
    <Link viewTransition to="/arenas?tab=champions" className="cp-back">
      ‹ 返回英雄排行
    </Link>
  );

  if (error && !detail) {
    return (
      <div className="champion-page">
        {backLink}
        <NoData
          title="英雄详情加载失败"
          description={error}
          bordered
          extra={
            <Button
              onClick={() => {
                setError("");
                setReloadKey((key) => key + 1);
              }}
            >
              重新加载
            </Button>
          }
        />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="champion-page">
        {backLink}
        <div className="champion-layout">
          <aside className="champion-aside">
            <Card className="cp-profile">
              <div className="skeleton-stack">
                <Skeleton variant="rect" heightValue={96} />
                <Skeleton variant="paragraph" rows={3} />
              </div>
            </Card>
          </aside>
          <div className="champion-main">
            <div className="skeleton-stack">
              <Skeleton variant="rect" heightValue={72} />
              <Skeleton variant="paragraph" rows={6} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const tabItems = [
    {
      key: "augments",
      label: "海克斯",
      children: (
        <AugmentsPanel
          detail={detail}
          query={augQuery}
          rarity={augRarity}
          stage={augStage}
          onQuery={setAugQuery}
          onRarity={setAugRarity}
          onStage={setAugStage}
        />
      ),
    },
    { key: "playstyle", label: "玩法", children: <PlaystylePanel detail={detail} /> },
    { key: "builds", label: "构筑", children: <BuildsPanel detail={detail} /> },
    {
      key: "items",
      label: "装备",
      children: (
        <ItemsPanel
          detail={detail}
          source={itemSource}
          slot={itemSlot}
          onSource={setItemSource}
          onSlot={setItemSlot}
        />
      ),
    },
    { key: "combos", label: "海克斯组合", children: <CombosPanel detail={detail} /> },
  ];

  return (
    <div className="champion-page" ref={scopeRef}>
      {backLink}
      <div className="champion-layout">
        <ChampionAside detail={detail} />
        <div className="champion-main">
          <KpiGrid stats={detail.champion.stats} />
          <Tabs
            activeKey={tab}
            onChange={setTab}
            items={tabItems}
            className="cp-tabs"
            aria-label="英雄数据分类"
          />
        </div>
      </div>
    </div>
  );
}
