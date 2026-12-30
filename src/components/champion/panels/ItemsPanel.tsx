import { useMemo } from "react";
import type { TableColumn } from "animal-island-ui";
import type { ChampionDetail, ItemStatRow } from "../../../api/types";
import { useStaticData } from "../../../data/staticData";
import { SLOTS } from "../../../lib/constants";
import { gainOf, pct } from "../../../lib/format";
import { ItemIcon } from "../../common/icons";
import { FilterChip, GainText, SampleNote } from "../../common/ui";
import StatTable from "../StatTable";

type ItemSource = "filtered" | "unfiltered";

interface ItemsPanelProps {
  detail: ChampionDetail;
  source: ItemSource;
  slot: string;
  onSource: (value: ItemSource) => void;
  onSlot: (value: string) => void;
}

/** 装备 Tab：按数据范围与出装顺序查看装备胜率，附带海克斯联动提示 */
export default function ItemsPanel({ detail, source, slot, onSource, onSlot }: ItemsPanelProps) {
  const { aramItems } = useStaticData();
  const base = detail.champion.stats.winRate;
  const bag = detail.items[source];

  const rows = useMemo(() => {
    const list = slot === "all" ? bag.all : (bag.slots[slot] ?? []);
    return list.slice().sort((a, b) => a.rank - b.rank);
  }, [bag, slot]);

  const columns = useMemo<TableColumn<ItemStatRow>[]>(
    () => [
      {
        title: "排名",
        dataIndex: "rank",
        width: 78,
        render: (value) => <span className="cp-rank">#{String(value)}</span>,
      },
      {
        title: "装备",
        render: (_value, row) => {
          const entry = aramItems[String(row.id)];
          const syn = row.augmentSpecific?.[0];
          const synSlot = syn?.slot ?? (slot !== "all" ? slot : "");
          return (
            <span className="cp-main-cell">
              <ItemIcon id={row.id} size={30} />
              <span className="cp-item-text">
                <span className="cp-name">
                  {entry?.[0] ?? `装备 ${row.id}`}
                  {syn ? (
                    <span
                      className="syn-chip"
                      data-tip-type="synergy"
                      data-syn-aug={syn.id}
                      data-syn-item={row.id}
                      data-syn-slot={synSlot}
                      data-syn-combined={syn.winRate}
                      data-syn-base={row.winRate}
                      data-syn-delta={syn.synergyDelta}
                      data-syn-pick={syn.pickRate}
                    >
                      联动
                    </span>
                  ) : null}
                </span>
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
    [aramItems, base, slot],
  );

  return (
    <div className="cp-panel">
      <div className="filter-row">
        <span className="filter-label">数据范围</span>
        <div className="filter-chips">
          {[
            ["filtered", "筛选后"],
            ["unfiltered", "全部"],
          ].map(([value, label]) => (
            <FilterChip
              key={value}
              active={source === value}
              onClick={() => onSource(value as ItemSource)}
            >
              {label}
            </FilterChip>
          ))}
        </div>
      </div>
      <div className="filter-row">
        <span className="filter-label">出装顺序</span>
        <div className="filter-chips">
          {[["all", "单件装备"], ...SLOTS.map((item) => [item, `第 ${item} 件`])].map(
            ([value, label]) => (
              <FilterChip key={value} active={slot === value} onClick={() => onSlot(value)}>
                {label}
              </FilterChip>
            ),
          )}
        </div>
      </div>

      <p className="cp-count">共 {rows.length} 件装备</p>
      <StatTable columns={columns} rows={rows} rowKey={(row) => String(row.id)} />
    </div>
  );
}
