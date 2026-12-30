import { CountUp } from "animal-island-ui";
import type { ChampionStats } from "../../api/types";
import { formatDuration, formatNumber } from "../../lib/format";

/** 顶部 6 个核心指标，数字使用 CountUp 滚动 */
export default function KpiGrid({ stats }: { stats: ChampionStats }) {
  return (
    <div className="cp-kpis">
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">
          <CountUp
            className="kpi-count"
            end={stats.kda}
            decimalPlaces={2}
            duration={0.8}
            isCounting
          />
        </div>
        <span>平均 KDA</span>
      </div>
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">
          <CountUp
            className="kpi-count"
            end={stats.damageToChampions}
            formatter={formatNumber}
            duration={0.8}
            isCounting
          />
        </div>
        <span>对英雄伤害</span>
      </div>
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">
          <CountUp
            className="kpi-count"
            end={stats.damageTaken}
            formatter={formatNumber}
            duration={0.8}
            isCounting
          />
        </div>
        <span>承受伤害</span>
      </div>
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">
          <CountUp
            className="kpi-count"
            end={stats.killParticipation * 100}
            decimalPlaces={1}
            suffix="%"
            duration={0.8}
            isCounting
          />
        </div>
        <span>参团率</span>
      </div>
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">
          <CountUp
            className="kpi-count"
            end={stats.damageShare * 100}
            decimalPlaces={1}
            suffix="%"
            duration={0.8}
            isCounting
          />
        </div>
        <span>伤害占比</span>
      </div>
      <div className="cp-kpi" data-reveal>
        <div className="cp-kpi-value">{formatDuration(stats.gameDuration)}</div>
        <span>游戏时长</span>
      </div>
    </div>
  );
}
