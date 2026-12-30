import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Card, NoData, Skeleton, Title } from "animal-island-ui";
import { fetchFunStats } from "../api/client";
import type {
  AugmentSynergyRow,
  ChampionCounterRow,
  ChampionDuoRow,
  FunChampionRow,
  FunStatsPayload,
} from "../api/types";
import { useReveal } from "../animations/gsap";
import { AugmentIcon, ChampionIcon } from "../components/common/icons";
import { FilterChip, SourceNote } from "../components/common/ui";
import { useStaticData } from "../data/staticData";
import { formatNumber } from "../lib/format";

type SectionKey = "discover" | "battle" | "synergy";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "discover", label: "发现与反差" },
  { key: "battle", label: "战斗表现" },
  { key: "synergy", label: "组合与克制" },
];

const MAP_NAMES: Record<number, string> = {
  1: "嚎哭深渊",
  2: "莲华栈桥",
  3: "屠夫之桥",
};

/** 0-1 概率转百分比文案 */
const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

/** 带正负号的相对变化 */
const signedPercent = (value: number): string =>
  `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;

function DeltaTag({ value }: { value?: number }) {
  if (value === undefined) return null;
  return (
    <i className={`fun-delta ${value >= 0 ? "is-up" : "is-down"}`}>{signedPercent(value)}</i>
  );
}

function FunCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Card className="fun-card" data-reveal>
      <div className="fun-card-head">
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
      <ol className="fun-list">{children}</ol>
    </Card>
  );
}

function ChampionList({
  rows,
  sub,
  value,
  valueLabel,
}: {
  rows: FunChampionRow[];
  sub: (row: FunChampionRow) => ReactNode;
  value: (row: FunChampionRow) => ReactNode;
  valueLabel: ReactNode;
}) {
  const { aramChampions } = useStaticData();

  return rows.map((row) => (
    <li className="fun-row" key={`${row.championId}-${row.rank}`}>
      <span className="fun-rank">{row.rank}</span>
      <ChampionIcon id={row.championId} size={30} />
      <span className="fun-body">
        <b>{aramChampions[String(row.championId)]?.[0]}</b>
        <small>{sub(row)}</small>
      </span>
      <span className="fun-metric">
        <b>{value(row)}</b>
        <small>{valueLabel}</small>
      </span>
    </li>
  ));
}

interface PairNode {
  type: "augment" | "champion";
  id: number;
  name?: string;
}

interface PairRow {
  key: string;
  rank: number;
  nodes: PairNode[];
  separator: string;
  pickRate: number;
  winRate: number;
  delta: number;
}

function PairList({ rows }: { rows: PairRow[] }) {
  return rows.map((row) => (
    <li className="fun-row is-pair" key={row.key}>
      <span className="fun-rank">{row.rank}</span>
      <span className="fun-body">
        <span className="fun-pair">
          {row.nodes.map((node, index) => (
            <span className="fun-node" key={index}>
              {index > 0 ? <em className="fun-sep">{row.separator}</em> : null}
              {node.type === "augment" ? (
                <AugmentIcon id={node.id} size={26} />
              ) : (
                <ChampionIcon id={node.id} size={24} />
              )}
              {node.name ? <span>{node.name}</span> : null}
            </span>
          ))}
        </span>
        <small>选取率 {percent(row.pickRate)}</small>
      </span>
      <span className="fun-metric">
        <b>{percent(row.winRate)}</b>
        <small>
          胜率 <DeltaTag value={row.delta} />
        </small>
      </span>
    </li>
  ));
}

// 数据 10 分钟内不变，切走 tab 再回来直接复用上次结果
let funStatsCache: FunStatsPayload | null = null;

export default function FunStatsPage() {
  const [payload, setPayload] = useState<FunStatsPayload | null>(funStatsCache);
  const [loading, setLoading] = useState(!funStatsCache);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [section, setSection] = useState<SectionKey>("discover");

  const { aramAugments, aramChampions } = useStaticData();
  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef, { deps: [payload, section], distance: 8, stagger: 0.03, duration: 0.35 });

  useEffect(() => {
    if (payload) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchFunStats(controller.signal)
      .then((result) => {
        funStatsCache = result;
        setPayload(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "趣味榜单暂时不可用");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [payload, reloadKey]);

  const retry = () => {
    funStatsCache = null;
    setPayload(null);
    setReloadKey((key) => key + 1);
  };

  const data = payload?.data;
  const groupCount = data ? Object.keys(data).length : 0;

  const augmentPairs = useMemo<PairRow[]>(() => {
    const rows: AugmentSynergyRow[] = data?.augmentSoulmates.rows ?? [];
    return rows.map((row) => ({
      key: row.augmentIds.join("-"),
      rank: row.rank,
      nodes: row.augmentIds.map((id) => ({
        type: "augment" as const,
        id,
        name: aramAugments[String(id)]?.[0],
      })),
      separator: "+",
      pickRate: row.pickRate,
      winRate: row.winRate,
      delta: row.delta,
    }));
  }, [data, aramAugments]);

  const bestDuoPairs = useMemo<PairRow[]>(() => {
    const rows: ChampionDuoRow[] = data?.bestDuos.rows ?? [];
    return rows.map((row) => ({
      key: row.championIds.join("-"),
      rank: row.rank,
      nodes: row.championIds.map((id) => ({
        type: "champion" as const,
        id,
        name: aramChampions[String(id)]?.[0],
      })),
      separator: "+",
      pickRate: row.pickRate,
      winRate: row.winRate,
      delta: row.delta,
    }));
  }, [data, aramChampions]);

  const worstDuoPairs = useMemo<PairRow[]>(() => {
    const rows: ChampionDuoRow[] = data?.worstDuos.rows ?? [];
    return rows.map((row) => ({
      key: row.championIds.join("-"),
      rank: row.rank,
      nodes: row.championIds.map((id) => ({
        type: "champion" as const,
        id,
        name: aramChampions[String(id)]?.[0],
      })),
      separator: "+",
      pickRate: row.pickRate,
      winRate: row.winRate,
      delta: row.delta,
    }));
  }, [data, aramChampions]);

  const counterPairs = useMemo<PairRow[]>(() => {
    const rows: ChampionCounterRow[] = data?.strongestCounters.rows ?? [];
    return rows.map((row) => ({
      key: `${row.winnerChampionId}-${row.loserChampionId}`,
      rank: row.rank,
      nodes: [row.winnerChampionId, row.loserChampionId].map((id) => ({
        type: "champion" as const,
        id,
        name: aramChampions[String(id)]?.[0],
      })),
      separator: "克制",
      pickRate: row.pickRate,
      winRate: row.winRate,
      delta: row.delta,
    }));
  }, [data, aramChampions]);

  return (
    <div className="rank-page fun-page" ref={scopeRef}>
      <div className="page-head" data-reveal>
        <div>
          <h1 className="page-title">
            <Title size="large" color="app-teal">
              趣味榜单
            </Title>
          </h1>
          <p className="page-sub">冷门反差、战斗表现与组合克制，一次看完全部数据。</p>
        </div>
        <span className="page-badge">
          {payload?.version ? `数据版本 ${payload.version}` : "ARAMKit 聚合数据"}
        </span>
      </div>

      {loading ? (
        <div className="fun-skeleton">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} variant="rect" heightValue={220} />
          ))}
        </div>
      ) : null}

      {!loading && error ? (
        <NoData
          variant="default"
          title="趣味榜单加载失败"
          description={error}
          bordered
          extra={<Button onClick={retry}>重新加载</Button>}
        />
      ) : null}

      {!loading && !error && data ? (
        <>
          <div className="fun-summary" data-reveal>
            <div className="fun-summary-item">
              <span>数据日期</span>
              <strong>{payload?.dataDate || "—"}</strong>
            </div>
            <div className="fun-summary-item">
              <span>榜单数量</span>
              <strong>{groupCount} 个</strong>
            </div>
            <div className="fun-summary-item">
              <span>每榜展示</span>
              <strong>前 10 名</strong>
            </div>
            <div className="fun-summary-item">
              <span>数据版本</span>
              <strong>{payload?.version || "—"}</strong>
            </div>
          </div>

          <div className="fun-section-tabs" data-reveal>
            {SECTIONS.map((item) => (
              <FilterChip
                key={item.key}
                active={section === item.key}
                onClick={() => setSection(item.key)}
              >
                {item.label}
              </FilterChip>
            ))}
          </div>

          {section === "discover" ? (
            <div className="fun-grid">
              <FunCard title="冷门高胜率榜" subtitle="选取率较低，但胜率明显更高。">
                <ChampionList
                  rows={data.hiddenGems.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => percent(row.winRate!)}
                  valueLabel="胜率"
                />
              </FunCard>

              <FunCard title="热门陷阱榜" subtitle="选的人很多，但表现低于平均。">
                <ChampionList
                  rows={data.popularTraps.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => percent(row.winRate!)}
                  valueLabel="胜率"
                />
              </FunCard>

              <FunCard title="速推能手榜" subtitle="短局胜率相对基准提升最多。">
                <ChampionList
                  rows={data.shortGameSpecialists.rows}
                  sub={(row) => (
                    <>
                      基准 {percent(row.baselineWinRate!)} <DeltaTag value={row.delta} />
                    </>
                  )}
                  value={(row) => percent(row.winRate!)}
                  valueLabel="胜率"
                />
              </FunCard>

              <FunCard title="长局专家榜" subtitle="长局胜率相对基准提升最多。">
                <ChampionList
                  rows={data.longGameSpecialists.rows}
                  sub={(row) => (
                    <>
                      基准 {percent(row.baselineWinRate!)} <DeltaTag value={row.delta} />
                    </>
                  )}
                  value={(row) => percent(row.winRate!)}
                  valueLabel="胜率"
                />
              </FunCard>

              <FunCard title="阵营差异榜" subtitle="蓝色方与红色方胜率差距最大的英雄。">
                <ChampionList
                  rows={data.sideSensitive.rows}
                  sub={(row) => (
                    <>
                      红方 {percent(row.redWinRate!)} · 选取率 {percent(row.pickRate)}
                    </>
                  )}
                  value={(row) => signedPercent(row.delta!)}
                  valueLabel="蓝方优势"
                />
              </FunCard>

              <FunCard title="地图专精榜" subtitle="在特定地图上表现明显更好的英雄。">
                <ChampionList
                  rows={data.mapSpecialists.rows}
                  sub={(row) => (
                    <>
                      地图 {MAP_NAMES[row.mapVariantId!]} <DeltaTag value={row.delta} />
                    </>
                  )}
                  value={(row) => percent(row.winRate!)}
                  valueLabel="胜率"
                />
              </FunCard>
            </div>
          ) : null}

          {section === "battle" ? (
            <div className="fun-grid">
              <FunCard title="场均伤害榜" subtitle="对英雄造成的场均伤害最高。">
                <ChampionList
                  rows={data.damageKings.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => formatNumber(Math.round(row.damageToChampions!))}
                  valueLabel="场均伤害"
                />
              </FunCard>

              <FunCard title="场均承伤榜" subtitle="每局承受伤害最高的英雄。">
                <ChampionList
                  rows={data.tankKings.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => formatNumber(Math.round(row.durability!))}
                  valueLabel="场均承伤"
                />
              </FunCard>

              <FunCard title="场均治疗榜" subtitle="为队友提供治疗量最高。">
                <ChampionList
                  rows={data.battleMedics.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => formatNumber(Math.round(row.allySustain!))}
                  valueLabel="场均治疗"
                />
              </FunCard>

              <FunCard title="推塔伤害榜" subtitle="对防御塔造成伤害最高。">
                <ChampionList
                  rows={data.towerBreakers.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => formatNumber(Math.round(row.turretDamage!))}
                  valueLabel="场均推塔伤害"
                />
              </FunCard>

              <FunCard title="多杀收割榜" subtitle="场均多杀次数最高。">
                <ChampionList
                  rows={data.multikillMagnets.rows}
                  sub={(row) => <>选取率 {percent(row.pickRate)}</>}
                  value={(row) => row.multikills!.toFixed(1)}
                  valueLabel="场均多杀"
                />
              </FunCard>
            </div>
          ) : null}

          {section === "synergy" ? (
            <div className="fun-grid">
              <FunCard title="海克斯协同榜" subtitle="同队同时选择时，胜率提升最多的海克斯组合。">
                <PairList rows={augmentPairs} />
              </FunCard>

              <FunCard title="最佳搭档榜" subtitle="同队组合中胜率提升最多的英雄双人组。">
                <PairList rows={bestDuoPairs} />
              </FunCard>

              <FunCard title="最差搭档榜" subtitle="同队组合中胜率下降最多的英雄双人组。">
                <PairList rows={worstDuoPairs} />
              </FunCard>

              <FunCard title="超预期克制榜" subtitle="对位胜率超出基准最多的英雄组合。">
                <PairList rows={counterPairs} />
              </FunCard>
            </div>
          ) : null}

          <SourceNote>
            榜单来自 ARAMKit 公开聚合统计，按近期对局计算，非官方数据，仅供参考。
          </SourceNote>
        </>
      ) : null}
    </div>
  );
}
