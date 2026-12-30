import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Card, Input, NoData, Skeleton, Title } from "animal-island-ui";
import { fetchRanking, type RankEndpoint } from "../api/client";
import type { RankRow } from "../api/types";
import { useReveal } from "../animations/gsap";
import { useStaticData } from "../data/staticData";
import { FilterChip, SourceNote, TierBadge } from "../components/common/ui";
import { AugmentIcon, ItemIcon } from "../components/common/icons";
import {
  ITEM_ROLES,
  PAGE_SIZE,
  RARITIES,
  RARITY_LABEL,
  SLOTS,
  STAGES,
} from "../lib/constants";
import { pct } from "../lib/format";

export type RankKind = "augments" | "items";

interface RankConfig {
  endpoint: RankEndpoint;
  title: string;
  sub: string;
  search: string;
  color: "app-teal" | "app-yellow" | "app-orange";
}

const RANK_CONFIG: Record<RankKind, RankConfig> = {
  augments: {
    endpoint: "augment",
    title: "海克斯排行",
    sub: "按海克斯阶段与稀有度查看强化胜率，挑选更适合当前阵容的组合。",
    search: "搜索海克斯名称…",
    color: "app-yellow",
  },
  items: {
    endpoint: "item",
    title: "装备排行",
    sub: "按职业与出装顺序查看装备胜率，了解不同英雄的装备选择。",
    search: "搜索装备名称…",
    color: "app-orange",
  },
};

/** 三类排行返回结构不同，这里统一成可选字段，按类型取用 */
interface RankData {
  rows?: RankRow[];
  all?: RankRow[];
  stages?: Record<string, RankRow[]>;
  roles?: Record<string, { all: RankRow[] }>;
  slots?: Record<string, RankRow[]>;
}

interface RankPayload {
  data: RankData;
  dataDate: string;
}

// 排行数据 30 分钟内不变，切换页面时复用
const rankingCache = new Map<RankEndpoint, RankPayload>();

interface RankEntry {
  key: number;
  rank: number;
  name: string;
  sub: string;
  tier: string;
  icon: ReactNode;
  winRate: number;
  pickRate: number;
}

interface RankPageProps {
  type: RankKind;
}

export default function RankPage({ type }: RankPageProps) {
  const config = RANK_CONFIG[type];
  const { aramAugments, aramItems } = useStaticData();

  const [payload, setPayload] = useState<RankPayload | null>(
    () => rankingCache.get(config.endpoint) ?? null,
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!payload);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState("ALL");
  const [stage, setStage] = useState("all");
  const [role, setRole] = useState("ALL");
  const [slot, setSlot] = useState("all");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef, { deps: [payload, type], distance: 8, stagger: 0.03, duration: 0.35 });

  useEffect(() => {
    if (payload) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchRanking(config.endpoint, controller.signal)
      .then((result) => {
        const normalized = result as RankPayload;
        rankingCache.set(config.endpoint, normalized);
        setPayload(normalized);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "排行数据暂时不可用");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [config.endpoint, payload, reloadKey]);

  // 元数据对不上说明拿到的是过渡数据，绕过服务端缓存静默刷新一次
  const autoRetriedRef = useRef(false);
  useEffect(() => {
    if (!payload || autoRetriedRef.current) return;
    const rows = payload.data.all ?? [];
    const meta = type === "augments" ? aramAugments : aramItems;
    if (!meta || rows.length < 10) return;
    if (rows.every((row) => meta[String(row.id)])) return;

    autoRetriedRef.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchRanking(config.endpoint, controller.signal, true)
        .then((result) => {
          const normalized = result as RankPayload;
          rankingCache.set(config.endpoint, normalized);
          setPayload(normalized);
        })
        .catch(() => {
          // 刷新失败时保留现有数据，不打断浏览
        });
    }, 600);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [payload, type, aramAugments, aramItems, config.endpoint]);

  const entries = useMemo<RankEntry[]>(() => {
    if (!payload) return [];
    const data = payload.data;
    const keyword = query.trim().toLowerCase();
    const match = (text: string) => !keyword || text.toLowerCase().includes(keyword);

    if (type === "augments") {
      const rows = stage === "all" ? (data.all ?? []) : (data.stages?.[stage] ?? []);
      return rows
        .map((row) => {
          const entry = aramAugments[String(row.id)];
          const name = entry?.[0] ?? `海克斯 ${row.id}`;
          const stages = row.availableStages ?? [];
          const sub = [
            RARITY_LABEL[entry?.[2] ?? ""] ?? "海克斯",
            stages.map((item) => `阶段 ${item}`).join(" · "),
          ]
            .filter(Boolean)
            .join(" · ");
          return {
            key: row.id,
            rank: row.rank,
            name,
            sub,
            tier: row.tier,
            icon: <AugmentIcon id={row.id} size={36} className="rank-augment" />,
            winRate: row.winRate,
            pickRate: row.pickRate,
          };
        })
        .filter((entry) => {
          const item = aramAugments[String(entry.key)];
          if (rarity !== "ALL" && item?.[2] !== rarity) return false;
          return match(entry.name);
        });
    }

    const rows =
      slot !== "all"
        ? (data.slots?.[slot] ?? [])
        : role !== "ALL"
          ? (data.roles?.[role]?.all ?? [])
          : (data.all ?? []);
    return rows
      .map((row) => {
        const entry = aramItems[String(row.id)];
        const name = entry?.[0] ?? `装备 ${row.id}`;
        return {
          key: row.id,
          rank: row.rank,
          name,
          sub: entry?.[2] ? `${entry[2]} 金币` : "",
          tier: row.tier,
          icon: <ItemIcon id={row.id} size={36} />,
          winRate: row.winRate,
          pickRate: row.pickRate,
        };
      })
      .filter((entry) => match(entry.name));
  }, [payload, query, rarity, stage, role, slot, type, aramAugments, aramItems]);

  const visible = entries.slice(0, limit);
  const rest = entries.length - visible.length;

  const resetPaging = () => setLimit(PAGE_SIZE);
  const retry = () => {
    rankingCache.delete(config.endpoint);
    setPayload(null);
    setReloadKey((key) => key + 1);
  };

  return (
    <div className="rank-page" ref={scopeRef}>
      <div className="page-head" data-reveal>
        <div>
          <h1 className="page-title">
            <Title size="large" color={config.color}>
              {config.title}
            </Title>
          </h1>
          <p className="page-sub">{config.sub}</p>
        </div>
        <span className="page-badge">ARAMKit 聚合数据</span>
      </div>

      <Card className="rank-card" data-reveal>
        <div className="rank-toolbar">
          <Input
            className="rank-search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              resetPaging();
            }}
            onClear={() => {
              setQuery("");
              resetPaging();
            }}
            allowClear
            size="large"
            placeholder={config.search}
            aria-label={config.search}
            autoComplete="off"
          />

          {type === "augments" ? (
            <>
              <div className="filter-row">
                <span className="filter-label">稀有度</span>
                <div className="filter-chips">
                  {[["ALL", "全部"], ...RARITIES.map((item) => [item, RARITY_LABEL[item]])].map(
                    ([value, label]) => (
                      <FilterChip
                        key={value}
                        active={rarity === value}
                        onClick={() => {
                          setRarity(value);
                          resetPaging();
                        }}
                      >
                        {label}
                      </FilterChip>
                    ),
                  )}
                </div>
              </div>
              <div className="filter-row">
                <span className="filter-label">阶段</span>
                <div className="filter-chips">
                  {[["all", "全部阶段"], ...STAGES.map((item) => [item, `阶段 ${item}`])].map(
                    ([value, label]) => (
                      <FilterChip
                        key={value}
                        active={stage === value}
                        onClick={() => {
                          setStage(value);
                          resetPaging();
                        }}
                      >
                        {label}
                      </FilterChip>
                    ),
                  )}
                </div>
              </div>
            </>
          ) : null}

          {type === "items" ? (
            <>
              <div className="filter-row">
                <span className="filter-label">职业</span>
                <div className="filter-chips">
                  {[["ALL", "全部"], ...ITEM_ROLES].map(([value, label]) => (
                    <FilterChip
                      key={value}
                      active={role === value}
                      onClick={() => {
                        setRole(value);
                        resetPaging();
                      }}
                    >
                      {label}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div className="filter-row">
                <span className="filter-label">出装顺序</span>
                <div className="filter-chips">
                  {[["all", "总体"], ...SLOTS.map((item) => [item, `第 ${item} 件`])].map(
                    ([value, label]) => (
                      <FilterChip
                        key={value}
                        active={slot === value}
                        onClick={() => {
                          setSlot(value);
                          resetPaging();
                        }}
                      >
                        {label}
                      </FilterChip>
                    ),
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {loading ? (
          <div className="rank-skeleton">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} variant="rect" heightValue={58} />
            ))}
          </div>
        ) : null}

        {!loading && error ? (
          <NoData
            variant="default"
            title="排行数据加载失败"
            description={error}
            bordered
            extra={<Button onClick={retry}>重新加载</Button>}
          />
        ) : null}

        {!loading && !error && payload ? (
          entries.length ? (
            <>
              <div className="rank-count">
                共 {entries.length} 项
                {payload.dataDate ? ` · 数据日期 ${payload.dataDate}` : ""}
              </div>

              <div className="rank-list-head">
                <span>排名</span>
                <span className="head-name">名称</span>
                <span className="head-center">梯队</span>
                <span className="head-metric">胜率</span>
                <span className="head-metric">选取率</span>
              </div>

              <div className="rank-list">
                {visible.map((entry) => {
                  const content = (
                    <>
                      <span className="rank-index">#{entry.rank}</span>
                      {entry.icon}
                      <span className="rank-main">
                        <span className="rank-name">{entry.name}</span>
                        {entry.sub ? <span className="rank-sub">{entry.sub}</span> : null}
                      </span>
                      <TierBadge tier={entry.tier} />
                      <span className="rank-metric">
                        <strong>{pct(entry.winRate * 100)}</strong>
                      </span>
                      <span className="rank-metric">
                        <strong>{pct(entry.pickRate * 100)}</strong>
                      </span>
                    </>
                  );

                  return (
                    <div key={entry.key} className="rank-row" data-reveal>
                      {content}
                    </div>
                  );
                })}
              </div>

              {rest > 0 ? (
                <Button
                  type="dashed"
                  block
                  className="rank-more"
                  onClick={() => setLimit((value) => value + PAGE_SIZE)}
                >
                  加载更多（还有 {rest} 项）
                </Button>
              ) : null}
            </>
          ) : (
            <NoData variant="search" title="没有符合条件的条目" bordered />
          )
        ) : null}
      </Card>

      <SourceNote>
        排行数据来自 ARAMKit 公开聚合统计，非官方数据，样本量与胜率仅供参考。
      </SourceNote>
    </div>
  );
}
