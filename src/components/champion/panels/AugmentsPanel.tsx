import { useMemo } from "react";
import { Input, type TableColumn } from "animal-island-ui";
import type { AugmentRow, ChampionDetail } from "../../../api/types";
import { useStaticData } from "../../../data/staticData";
import { RARITIES, RARITY_LABEL, STAGES } from "../../../lib/constants";
import { gainOf, pct } from "../../../lib/format";
import { AugmentIcon } from "../../common/icons";
import { FilterChip, GainText, SampleNote } from "../../common/ui";
import StatTable from "../StatTable";

interface AugmentsPanelProps {
  detail: ChampionDetail;
  query: string;
  rarity: string;
  stage: string;
  onQuery: (value: string) => void;
  onRarity: (value: string) => void;
  onStage: (value: string) => void;
}

/** 海克斯 Tab：按稀有度与阶段筛选英雄适配的海克斯 */
export default function AugmentsPanel({
  detail,
  query,
  rarity,
  stage,
  onQuery,
  onRarity,
  onStage,
}: AugmentsPanelProps) {
  const { aramAugments } = useStaticData();
  const base = detail.champion.stats.winRate;

  const rows = useMemo(() => {
    const bag = stage === "all" ? detail.augments.all : (detail.augments.stages[stage] ?? []);
    const keyword = query.trim().toLowerCase();
    return bag
      .filter((row) => {
        const entry = aramAugments[String(row.id)];
        if (rarity !== "ALL" && entry?.[2] !== rarity) return false;
        return !keyword || String(entry?.[0] ?? "").toLowerCase().includes(keyword);
      })
      .slice()
      .sort((a, b) => a.rank - b.rank);
  }, [detail.augments, stage, query, rarity, aramAugments]);

  const columns = useMemo<TableColumn<AugmentRow>[]>(
    () => [
      {
        title: "排名",
        dataIndex: "rank",
        width: 78,
        render: (value) => <span className="cp-rank">#{String(value)}</span>,
      },
      {
        title: "海克斯",
        render: (_value, row) => {
          const entry = aramAugments[String(row.id)];
          return (
            <span className="cp-main-cell">
              <AugmentIcon id={row.id} size={30} />
              <span className="cp-item-text">
                <span className="cp-name">{entry?.[0] ?? `海克斯 ${row.id}`}</span>
                <SampleNote sample={row.sampleCount} />
              </span>
            </span>
          );
        },
      },
      {
        title: "胜率",
        width: 96,
        align: "right",
        render: (_value, row) => pct(row.winRate * 100),
      },
      {
        title: "选取率",
        width: 96,
        align: "right",
        render: (_value, row) => pct(row.pickRate * 100),
      },
      {
        title: "收益",
        width: 96,
        align: "right",
        render: (_value, row) => <GainText gain={gainOf(row.winRate, base)} />,
      },
    ],
    [aramAugments, base],
  );

  return (
    <div className="cp-panel">
      <Input
        className="rank-search"
        size="large"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onClear={() => onQuery("")}
        allowClear
        placeholder="搜索海克斯…"
        aria-label="搜索海克斯"
        autoComplete="off"
      />
      <div className="filter-row">
        <span className="filter-label">稀有度</span>
        <div className="filter-chips">
          {[["ALL", "全部"], ...RARITIES.map((item) => [item, RARITY_LABEL[item]])].map(
            ([value, label]) => (
              <FilterChip key={value} active={rarity === value} onClick={() => onRarity(value)}>
                {label}
              </FilterChip>
            ),
          )}
        </div>
      </div>
      <div className="filter-row">
        <span className="filter-label">阶段</span>
        <div className="filter-chips">
          {[["all", "全阶段"], ...STAGES.map((item) => [item, `阶段 ${item}`])].map(
            ([value, label]) => (
              <FilterChip key={value} active={stage === value} onClick={() => onStage(value)}>
                {label}
              </FilterChip>
            ),
          )}
        </div>
      </div>

      <p className="cp-count">共 {rows.length} 个海克斯</p>
      <StatTable
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
      />
    </div>
  );
}
