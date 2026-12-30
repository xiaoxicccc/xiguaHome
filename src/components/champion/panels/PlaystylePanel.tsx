import { useMemo } from "react";
import type { TableColumn } from "animal-island-ui";
import type { ChampionDetail, SkillRow, SummonerRow } from "../../../api/types";
import { useStaticData } from "../../../data/staticData";
import { formatNumber, pct } from "../../../lib/format";
import { SpellIcon } from "../../common/icons";
import StatTable from "../StatTable";
import SkillOrder from "../SkillOrder";

/** 玩法 Tab：技能加点与召唤师技能推荐 */
export default function PlaystylePanel({ detail }: { detail: ChampionDetail }) {
  const { aramSpells } = useStaticData();
  const championId = detail.champion.id;

  const skills = useMemo(
    () => detail.skills.slice().sort((a, b) => a.rank - b.rank),
    [detail.skills],
  );
  const summoners = useMemo(
    () => detail.summoners.slice().sort((a, b) => a.rank - b.rank),
    [detail.summoners],
  );

  const skillColumns = useMemo<TableColumn<SkillRow>[]>(
    () => [
      {
        title: "排名",
        dataIndex: "rank",
        width: 78,
        render: (value) => <span className="cp-rank">#{String(value)}</span>,
      },
      {
        title: "方案",
        render: (_value, row) => (
          <span className="cp-main-cell">
            <SkillOrder championId={championId} order={row.order} />
            <span className="cp-name">{row.order}</span>
          </span>
        ),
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
    [championId],
  );

  const summonerColumns = useMemo<TableColumn<SummonerRow>[]>(
    () => [
      {
        title: "排名",
        dataIndex: "rank",
        width: 78,
        render: (value) => <span className="cp-rank">#{String(value)}</span>,
      },
      {
        title: "方案",
        render: (_value, row) => {
          const names = row.spells
            .map((spell) => aramSpells[String(spell.id)]?.[0])
            .filter(Boolean)
            .join(" + ");
          return (
            <span className="cp-main-cell">
              <span className="cp-spell-pair">
                {row.spells.map((spell) => (
                  <SpellIcon key={spell.id} id={spell.id} size={28} />
                ))}
              </span>
              <span className="cp-name">{names}</span>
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
    [aramSpells],
  );

  return (
    <div className="cp-panel">
      <section className="cp-sub">
        <h3>推荐技能加点</h3>
        <StatTable
          columns={skillColumns}
          rows={skills}
          rowKey={(row) => `${row.rank}-${row.order}`}
        />
      </section>
      <section className="cp-sub">
        <h3>推荐召唤师技能</h3>
        <StatTable
          columns={summonerColumns}
          rows={summoners}
          rowKey={(row) => String(row.rank)}
        />
      </section>
    </div>
  );
}
