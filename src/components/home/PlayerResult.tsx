import { useMemo } from "react";
import { Button, Card, CountUp } from "animal-island-ui";
import type { PlayerData } from "../../api/types";
import { formatDuration, pct, timeAgo } from "../../lib/format";
import { matchAwards, summarize } from "../../lib/summary";
import MatchList from "./MatchList";
import type { PosterModel } from "../poster/drawPoster";

interface PlayerResultProps {
  player: PlayerData;
  onSelectPlayer: (gameName: string, tagLine: string) => void;
  onOpenPoster: (model: PosterModel) => void;
}

export default function PlayerResult({ player, onSelectPlayer, onOpenPoster }: PlayerResultProps) {
  // 上游按时间正序返回，这里统一倒序，保证最近的对局在最上面
  const matches = useMemo(
    () =>
      [...player.matches].sort(
        (a, b) => new Date(b.gameCreationTime).getTime() - new Date(a.gameCreationTime).getTime(),
      ),
    [player.matches],
  );

  const stats = useMemo(() => summarize(matches), [matches]);

  const awards = useMemo(() => {
    let mvpCount = 0;
    let svpCount = 0;
    for (const match of matches) {
      const result = matchAwards(match);
      if (result?.selfIsMvp) mvpCount += 1;
      else if (result?.selfIsSvp) svpCount += 1;
    }
    return { mvpCount, svpCount };
  }, [matches]);

  const latest = matches[0]?.gameCreationTime;
  const latestText = latest ? timeAgo(latest) : "—";
  const score = player.performanceScore;
  const comment = player.performanceComment?.join(" · ") || "暂无评价";

  const overview = [
    { label: "总场次", value: String(stats.total) },
    { label: "场均 KDA", value: stats.kda.toFixed(2) },
    { label: "平均时长", value: formatDuration(stats.avgDuration) },
    { label: "最近对局", value: latestText },
  ];

  const metrics = [
    { label: "胜率", value: pct(stats.winRate) },
    { label: "伤害占比", value: pct(stats.avgShares.damage) },
    { label: "承伤占比", value: pct(stats.avgShares.taken) },
    { label: "经济占比", value: pct(stats.avgShares.gold) },
    { label: "参团率", value: pct(stats.avgShares.kp) },
    { label: "伤害转化", value: pct(stats.avgConversion) },
    { label: "场均击杀", value: (stats.kills / Math.max(1, stats.total)).toFixed(1) },
    { label: "场均助攻", value: (stats.assists / Math.max(1, stats.total)).toFixed(1) },
  ];

  return (
    <Card className="player-card">
      <header className="player-head">
        <div className="identity">
          <h2>
            {player.gameName}
            <span>#{player.tagLine}</span>
          </h2>
          <p className="meta">
            {player.platformId} · 最近对局 {latestText}
          </p>
        </div>
        <div className="head-actions">
          <span className="record">
            近 {stats.total} 局
            <b>
              {stats.wins} 胜 {stats.losses} 负
            </b>
          </span>
          <Button
            type="primary"
            onClick={() =>
              onOpenPoster({
                data: player,
                stats,
                matches,
                mvpCount: awards.mvpCount,
                svpCount: awards.svpCount,
              })
            }
          >
            生成海报
          </Button>
        </div>
      </header>

      <div className="player-body">
        <section className="score-block">
          <p className="block-label">预估海斗隐藏分</p>
          <div className="rating-line">
            <CountUp
              className="rating-number"
              end={player.rating}
              duration={0.9}
              easing="easeOutCubic"
              isCounting
            />
            <small>分</small>
          </div>
          <p className="rating-sub">
            误差 <b>±{player.marginOfError}</b> · 参考区间{" "}
            <b>
              {player.rating - player.marginOfError} – {player.rating + player.marginOfError}
            </b>
          </p>
        </section>

        <section className="eval-block">
          <p className="block-label">海斗综合评价</p>
          <p className="eval-value">
            {score ?? "—"}
            <span>/ 100</span>
          </p>
          <p className="eval-comment">{comment}</p>
          {score !== null ? (
            <div
              className="eval-meter"
              role="meter"
              aria-label="综合评价"
              aria-valuenow={score}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: score + "%" }} />
            </div>
          ) : null}
        </section>

        <section className="overview-block">
          <div className="overview-grid">
            {overview.map((item) => (
              <div key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="metric-grid">
        {metrics.map((metric) => (
          <div className="metric" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </div>
        ))}
      </div>

      <MatchList
        matches={matches}
        mvpCount={awards.mvpCount}
        svpCount={awards.svpCount}
        onSelectPlayer={onSelectPlayer}
      />
    </Card>
  );
}
