import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, NoData, Skeleton, Title } from "animal-island-ui";
import { fetchAugmentRarity } from "../api/client";
import type {
  AugmentRarity,
  AugmentRarityPayload,
  AugmentRarityRow,
  AugmentRaritySequence,
} from "../api/types";
import { useReveal } from "../animations/gsap";
import { FilterChip, SourceNote } from "../components/common/ui";
import { RARITY_LABEL } from "../lib/constants";
import { formatNumber } from "../lib/format";

/** 展示顺序与游戏一致：白银 → 黄金 → 棱彩 */
const RARITY_ORDER: AugmentRarity[] = ["silver", "gold", "prismatic"];
const STAGES = ["1", "2", "3", "4"];
const SEQUENCE_PAGE = 16;

/** 0-1 概率转百分比文案 */
const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

function RarityDot({ rarity }: { rarity: AugmentRarity }) {
  return <i className="rarity-dot" data-rarity={rarity} aria-hidden="true" />;
}

function RarityPill({ rarity }: { rarity: AugmentRarity }) {
  return (
    <span className="rarity-pill" data-rarity={rarity}>
      <RarityDot rarity={rarity} />
      {RARITY_LABEL[rarity]}
    </span>
  );
}

function ProbabilityBar({ rows }: { rows: AugmentRarityRow[] }) {
  return (
    <div className="rarity-bar" aria-hidden="true">
      {RARITY_ORDER.map((rarity) => {
        const row = rows.find((item) => item.rarity === rarity);
        return row ? (
          <span
            key={rarity}
            data-rarity={rarity}
            style={{ width: `${row.probability * 100}%` }}
          />
        ) : null;
      })}
    </div>
  );
}

function SequenceStages({ rarities }: { rarities: AugmentRarity[] }) {
  return (
    <span className="rarity-sequence">
      {rarities.map((rarity, index) => (
        <RarityPill key={index} rarity={rarity} />
      ))}
    </span>
  );
}

interface Prediction {
  nextIndex: number;
  nextRows: AugmentRarityRow[];
  total: number;
  top?: AugmentRaritySequence;
}

// 概率数据 10 分钟内不变，切走 tab 再回来直接复用上次结果
let rarityCache: AugmentRarityPayload | null = null;

export default function AugmentRarityPage() {
  const [payload, setPayload] = useState<AugmentRarityPayload | null>(rarityCache);
  const [loading, setLoading] = useState(!rarityCache);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [picks, setPicks] = useState<(AugmentRarity | null)[]>([null, null, null, null]);
  const [filters, setFilters] = useState<(AugmentRarity | "all")[]>(["all", "all", "all", "all"]);
  const [limit, setLimit] = useState(SEQUENCE_PAGE);

  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef, { deps: [payload], distance: 8, stagger: 0.03, duration: 0.35 });

  useEffect(() => {
    if (payload) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchAugmentRarity(controller.signal)
      .then((result) => {
        rarityCache = result;
        setPayload(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "概率数据暂时不可用");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [payload, reloadKey]);

  const retry = () => {
    rarityCache = null;
    setPayload(null);
    setReloadKey((key) => key + 1);
  };

  const stats = payload?.data;
  const sequenceRows = stats?.sequences.rows ?? [];

  // 根据已选轮次推算下一轮分布与最可能四连
  const prediction = useMemo<Prediction | null>(() => {
    if (!stats) return null;
    const matched = sequenceRows.filter((row) =>
      picks.every((pick, index) => !pick || row.rarities[index] === pick),
    );
    const total = matched.reduce((sum, row) => sum + row.probability, 0);
    const nextIndex = picks.findIndex((pick) => !pick);
    const nextRows =
      nextIndex < 0
        ? []
        : RARITY_ORDER.map((rarity) => ({
            rarity,
            sampleCount: 0,
            probability:
              total > 0
                ? matched
                    .filter((row) => row.rarities[nextIndex] === rarity)
                    .reduce((sum, row) => sum + row.probability, 0) / total
                : 0,
          }));
    return { nextIndex, nextRows, total, top: matched[0] };
  }, [stats, sequenceRows, picks]);

  // 趣味榜单：最常见、最罕见、各阶段最易出
  const fun = useMemo(() => {
    const top = sequenceRows.slice(0, 3);
    const rare = sequenceRows.slice(-3).reverse();
    const stageBest = STAGES.map((stage) => {
      const rows = stats?.stages[stage]?.rows ?? [];
      return [...rows].sort((a, b) => b.probability - a.probability)[0];
    });
    const golden = sequenceRows.find((row) => row.rarities.every((r) => r === "gold"));
    return { top, rare, stageBest, golden };
  }, [stats, sequenceRows]);

  const filtered = useMemo(
    () =>
      sequenceRows.filter((row) =>
        filters.every((filter, index) => filter === "all" || row.rarities[index] === filter),
      ),
    [sequenceRows, filters],
  );
  const maxProbability = filtered[0]?.probability ?? 1;
  const visible = filtered.slice(0, limit);
  const nextBest = prediction?.nextRows.reduce(
    (best, row) => (row.probability > best.probability ? row : best),
    prediction.nextRows[0],
  );
  const togglePick = (index: number, rarity: AugmentRarity) => {
    setPicks((current) =>
      current.map((value, i) => (i === index ? (value === rarity ? null : rarity) : value)),
    );
  };

  const updateFilter = (index: number, value: AugmentRarity | "all") => {
    setFilters((current) => current.map((item, i) => (i === index ? value : item)));
    setLimit(SEQUENCE_PAGE);
  };

  return (
    <div className="rank-page rarity-page" ref={scopeRef}>
      <div className="page-head" data-reveal>
        <div>
          <h1 className="page-title">
            <Title size="large" color="app-teal">
              海克斯概率
            </Title>
          </h1>
          <p className="page-sub">四轮稀有度分布、阶段衔接与趣味组合统计。</p>
        </div>
        <span className="page-badge">
          {payload?.version ? `数据版本 ${payload.version}` : "ARAMKit 聚合数据"}
        </span>
      </div>

      {loading ? (
        <div className="rarity-skeleton">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} variant="rect" heightValue={120} />
          ))}
        </div>
      ) : null}

      {!loading && error ? (
        <NoData
          variant="default"
          title="概率数据加载失败"
          description={error}
          bordered
          extra={<Button onClick={retry}>重新加载</Button>}
        />
      ) : null}

      {!loading && !error && stats ? (
        <>
          <div className="rarity-summary" data-reveal>
            <div className="rarity-summary-item">
              <span>样本对局</span>
              <strong>{formatNumber(stats.sequences.sampleCount)}</strong>
            </div>
            <div className="rarity-summary-item">
              <span>数据日期</span>
              <strong>{payload?.dataDate || "—"}</strong>
            </div>
            <div className="rarity-summary-item">
              <span>四连组合</span>
              <strong>{sequenceRows.length} 种</strong>
            </div>
            <div className="rarity-summary-item">
              <span>黄金四连概率</span>
              <strong>{fun.golden ? percent(fun.golden.probability) : "—"}</strong>
            </div>
          </div>

          <Card className="rank-card rarity-card" data-reveal>
            <div className="rarity-card-head">
              <div>
                <h2>实战概率预测器</h2>
                <p>四轮可按任意顺序选择，未选择的轮次会根据当前结果预测。</p>
              </div>
              <FilterChip active={false} onClick={() => setPicks([null, null, null, null])}>
                清空
              </FilterChip>
            </div>

            <div className="rarity-predictor">
              <div className="rarity-picks">
                {STAGES.map((stage, index) => (
                  <div className="rarity-pick" key={stage}>
                    <span className="rarity-pick-label">第 {index + 1} 选</span>
                    <div className="rarity-pick-chips">
                      {RARITY_ORDER.map((rarity) => (
                        <FilterChip
                          key={rarity}
                          active={picks[index] === rarity}
                          onClick={() => togglePick(index, rarity)}
                        >
                          <span className="rarity-chip-inner">
                            <RarityDot rarity={rarity} />
                            {RARITY_LABEL[rarity]}
                          </span>
                        </FilterChip>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rarity-result">
                {prediction?.top ? (
                  <>
                    <div className="rarity-result-head">
                      <span>
                        {prediction.nextIndex < 0
                          ? "该组合出现概率"
                          : `第 ${prediction.nextIndex + 1} 选概率`}
                      </span>
                      <strong className={prediction.nextIndex >= 0 ? "is-next" : undefined}>
                        {prediction.nextIndex >= 0 && nextBest
                          ? `${RARITY_LABEL[nextBest.rarity]} ${percent(nextBest.probability)}`
                          : percent(prediction.total)}
                      </strong>
                    </div>

                    {prediction.nextIndex >= 0 ? (
                      <>
                        <ProbabilityBar rows={prediction.nextRows} />
                        <div className="rarity-result-legend">
                          {prediction.nextRows.map((row) => (
                            <span key={row.rarity}>
                              <RarityDot rarity={row.rarity} />
                              {RARITY_LABEL[row.rarity]}
                              <b>{percent(row.probability)}</b>
                            </span>
                          ))}
                        </div>
                      </>
                    ) : null}

                    <div className="rarity-result-sub">最可能四连</div>
                    <SequenceStages rarities={prediction.top.rarities} />
                    <p className="rarity-result-note">
                      出现概率 {percent(prediction.top.probability)}
                    </p>
                  </>
                ) : (
                  <p className="rarity-result-note">当前选择没有匹配的组合，请调整后重试。</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="rank-card rarity-card" data-reveal>
            <div className="rarity-card-head">
              <div>
                <h2>阶段分布</h2>
                <p>比较第 1 至第 4 选三种稀有度的总体概率。</p>
              </div>
            </div>

            <div className="rarity-stage-grid">
              {STAGES.map((stage, index) => {
                const data = stats.stages[stage];
                return (
                  <div className="rarity-stage-card" key={stage}>
                    <div className="rarity-stage-head">
                      <strong>第 {index + 1} 选</strong>
                      <span>样本 {formatNumber(data.sampleCount)}</span>
                    </div>
                    <ProbabilityBar rows={data.rows} />
                    <div className="rarity-legend">
                      {RARITY_ORDER.map((rarity) => {
                        const row = data.rows.find((item) => item.rarity === rarity);
                        return row ? (
                          <span key={rarity}>
                            <RarityDot rarity={rarity} />
                            {RARITY_LABEL[rarity]}
                            <b>{percent(row.probability)}</b>
                          </span>
                        ) : null;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="rarity-fun-grid">
            <Card className="rarity-fun-card" data-reveal>
              <h3>最容易出现的四连</h3>
              <ol className="rarity-fun-list">
                {fun.top.map((row, index) => (
                  <li key={index}>
                    <span className="rarity-fun-rank">{index + 1}</span>
                    <SequenceStages rarities={row.rarities} />
                    <strong>{percent(row.probability)}</strong>
                  </li>
                ))}
              </ol>
              <p className="rarity-fun-foot">
                黄金四连出现概率 {fun.golden ? percent(fun.golden.probability) : "—"}
              </p>
            </Card>

            <Card className="rarity-fun-card" data-reveal>
              <h3>最罕见的四连</h3>
              <ol className="rarity-fun-list">
                {fun.rare.map((row, index) => (
                  <li key={index}>
                    <span className="rarity-fun-rank is-rare">{index + 1}</span>
                    <SequenceStages rarities={row.rarities} />
                    <strong>{percent(row.probability)}</strong>
                  </li>
                ))}
              </ol>
              <p className="rarity-fun-foot">越靠前越难遇到，遇到了可以截图留念。</p>
            </Card>

            <Card className="rarity-fun-card" data-reveal>
              <h3>各阶段最容易出</h3>
              <ul className="rarity-fun-list">
                {fun.stageBest.map((row, index) =>
                  row ? (
                    <li key={index} className="is-stage">
                      <span className="rarity-fun-stage">第 {index + 1} 选</span>
                      <RarityPill rarity={row.rarity} />
                      <strong>{percent(row.probability)}</strong>
                    </li>
                  ) : null,
                )}
              </ul>
            </Card>
          </div>

          <Card className="rank-card rarity-card" data-reveal>
            <div className="rarity-card-head">
              <div>
                <h2>下一阶段概率</h2>
                <p>当前阶段出现某个品质后，下一阶段各稀有度的出现概率。</p>
              </div>
            </div>

            <div className="rarity-transition-grid">
              {Object.entries(stats.transitions).map(([key, table]) => {
                const [from, to] = key.split("-");
                return (
                  <div className="rarity-transition" key={key}>
                    <h3>
                      第 {from} 选 → 第 {to} 选
                    </h3>
                    <div className="rarity-table-scroll">
                      <table className="rarity-matrix">
                        <thead>
                          <tr>
                            <th>当前</th>
                            {RARITY_ORDER.map((rarity) => (
                              <th key={rarity}>
                                <RarityDot rarity={rarity} />
                                {RARITY_LABEL[rarity]}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {RARITY_ORDER.map((current) => {
                            const row = table.rows.find((item) => item.rarity === current);
                            return (
                              <tr key={current}>
                                <th>
                                  <RarityPill rarity={current} />
                                </th>
                                {RARITY_ORDER.map((rarity) => {
                                  const cell = row?.next.find((item) => item.rarity === rarity);
                                  return (
                                    <td key={rarity}>
                                      {cell ? percent(cell.probability) : "—"}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="rank-card rarity-card" data-reveal>
            <div className="rarity-card-head">
              <div>
                <h2>四阶段组合概率</h2>
                <p>全部 {sequenceRows.length} 种四连组合，按出现概率从高到低排列。</p>
              </div>
            </div>

            <div className="rarity-sequence-filters">
              {STAGES.map((stage, index) => (
                <div className="filter-row" key={stage}>
                  <span className="filter-label">第 {index + 1} 选</span>
                  <div className="filter-chips">
                    <FilterChip
                      active={filters[index] === "all"}
                      onClick={() => updateFilter(index, "all")}
                    >
                      全部
                    </FilterChip>
                    {RARITY_ORDER.map((rarity) => (
                      <FilterChip
                        key={rarity}
                        active={filters[index] === rarity}
                        onClick={() => updateFilter(index, rarity)}
                      >
                        <span className="rarity-chip-inner">
                          <RarityDot rarity={rarity} />
                          {RARITY_LABEL[rarity]}
                        </span>
                      </FilterChip>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {filtered.length ? (
              <>
                <div className="rarity-table-scroll">
                  <table className="rarity-seq-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        {STAGES.map((stage, index) => (
                          <th key={stage}>第 {index + 1} 选</th>
                        ))}
                        <th className="is-right">出现概率</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((row, index) => (
                        <tr key={row.rarities.join("-")}>
                          <td>{index + 1}</td>
                          {row.rarities.map((rarity, stageIndex) => (
                            <td key={stageIndex}>
                              <RarityPill rarity={rarity} />
                            </td>
                          ))}
                          <td>
                            <div className="rarity-seq-prob">
                              <span className="rarity-seq-track">
                                <i
                                  style={{
                                    width: `${Math.max((row.probability / maxProbability) * 100, 2)}%`,
                                  }}
                                />
                              </span>
                              <strong>{percent(row.probability)}</strong>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filtered.length > visible.length ? (
                  <Button
                    type="dashed"
                    block
                    className="rank-more"
                    onClick={() => setLimit((value) => value + SEQUENCE_PAGE)}
                  >
                    加载更多（还有 {filtered.length - visible.length} 种）
                  </Button>
                ) : null}
              </>
            ) : (
              <NoData variant="search" title="没有符合条件的组合" bordered />
            )}
          </Card>

          <SourceNote>
            概率来自 ARAMKit 公开聚合统计，按四轮海克斯稀有度组合计算，非官方数据，仅供参考。
          </SourceNote>
        </>
      ) : null}
    </div>
  );
}
