import { useMemo } from "react";
import type { TableColumn } from "animal-island-ui";
import type { ChampionDetail, ComboRow } from "../../../api/types";
import { useStaticData } from "../../../data/staticData";
import { LOW_SAMPLE } from "../../../lib/constants";
import { formatNumber, pct } from "../../../lib/format";
import { AugmentIcon } from "../../common/icons";
import StatTable from "../StatTable";

/** 海克斯组合 Tab：两两组合的胜率 */
export default function CombosPanel({ detail }: { detail: ChampionDetail }) {
  const { aramAugments } = useStaticData();

  const rows = useMemo(
    () => Object.values(detail.augmentCombinations).sort((a, b) => a.rank - b.rank),
    [detail.augmentCombinations],
  );

  const columns = useMemo<TableColumn<ComboRow>[]>(
    () => [
      {
        title: "排名",
        dataIndex: "rank",
        width: 78,
        render: (value) => <span className="cp-rank">#{String(value)}</span>,
      },
      {
        title: "海克斯组合",
        render: (_value, row) => {
          const names = row.augmentIds
            .map((id) => aramAugments[String(id)]?.[0])
            .filter(Boolean)
            .join(" + ");
          return (
            <span className="cp-main-cell">
              <span className="cp-combo-icons">
                {row.augmentIds.map((id) => (
                  <AugmentIcon key={id} id={id} size={28} />
                ))}
              </span>
              <span className="cp-name">
                {names}
                {row.sampleCount < LOW_SAMPLE ? (
                  <span className="warn-dot" data-tip-sample={row.sampleCount}>
                    !
                  </span>
                ) : null}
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
        title: "样本",
        width: 96,
        align: "right",
        render: (_value, row) => formatNumber(row.sampleCount),
      },
    ],
    [aramAugments],
  );

  if (!rows.length) return <p className="cp-empty">暂无组合数据</p>;

  return (
    <div className="cp-panel">
      <p className="cp-count">共 {rows.length} 组海克斯组合</p>
      <StatTable columns={columns} rows={rows} rowKey={(row) => String(row.rank)} />
    </div>
  );
}
