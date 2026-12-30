import { useState } from "react";
import type { MatchSummary, Participant } from "../../api/types";
import { useStaticData } from "../../data/staticData";
import { formatNumber, formatDuration, pct, timeAgo } from "../../lib/format";
import { matchAwards, RESULT_MAP } from "../../lib/summary";
import { AugmentIcon, ChampionIcon, ItemIcon } from "../common/icons";

/** 汇总玩家的海克斯与装备图标 */
function BuildIcons({ participant }: { participant: Participant }) {
  const augmentIds = [
    participant.augment0,
    participant.augment1,
    participant.augment2,
    participant.augment3,
  ].filter((id) => id > 0);
  const itemIds = [
    participant.item0,
    participant.item1,
    participant.item2,
    participant.item3,
    participant.item4,
    participant.item5,
  ].filter((id) => id > 0);

  if (!augmentIds.length && !itemIds.length) return <span className="build-empty">—</span>;

  return (
    <span className="build-icons">
      <span className="build-augments">
        {augmentIds.map((id, index) => (
          <AugmentIcon key={`${id}-${index}`} id={id} size={20} />
        ))}
      </span>
      <span className="build-items">
        {itemIds.map((id, index) => (
          <ItemIcon key={`${id}-${index}`} id={id} size={22} />
        ))}
      </span>
    </span>
  );
}

/** 单个玩家的详细数据，展开十人列表后可见 */
function ParticipantDetail({ participant }: { participant: Participant }) {
  const conversion =
    participant.goldEarned > 0 ? (participant.totalDamage / participant.goldEarned) * 100 : NaN;
  const cells: [string, string][] = [
    ["伤害", formatNumber(participant.totalDamage)],
    ["承伤", formatNumber(participant.totalDamageTaken)],
    ["经济", formatNumber(participant.goldEarned)],
    ["参团", pct(participant.killParticipation * 100)],
    ["伤害转化", pct(conversion)],
    ["补刀", String(participant.totalMinionsKilled)],
    ["治疗队友", formatNumber(participant.totalHealsOnTeammates)],
    ["护盾队友", formatNumber(participant.totalDamageShieldedOnTeammates)],
  ];

  return (
    <div className="p-detail-grid">
      {cells.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

interface ParticipantRowProps {
  participant: Participant;
  badge?: string;
  onSelectPlayer: (gameName: string, tagLine: string) => void;
}

function ParticipantRow({ participant, badge, onSelectPlayer }: ParticipantRowProps) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((value) => !value);

  return (
    <div className={`participant-wrap${open ? " is-open" : ""}`}>
      <div
        className={`participant${participant.isSelf ? " is-self" : ""}`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        title="点击查看该玩家详细数据"
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          toggle();
        }}
      >
        <ChampionIcon id={participant.championId} size={30} />
        <span className="participant-name">
          {participant.isSelf ? (
            <span className="p-name-text">
              {participant.gameName}
              <small>#{participant.tagLine}</small>
            </span>
          ) : (
            <button
              type="button"
              className="p-name-btn"
              title={`查询 ${participant.gameName}#${participant.tagLine}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelectPlayer(participant.gameName, participant.tagLine);
              }}
            >
              <span className="p-name-text">
                {participant.gameName}
                <small>#{participant.tagLine}</small>
              </span>
            </button>
          )}
          {badge ? <span className={`tag-${badge.toLowerCase()}`}>{badge}</span> : null}
        </span>
        <span className="participant-kda">
          {participant.kills}/{participant.deaths}/{participant.assists}
        </span>
        <span className="participant-rating">{participant.rating ?? "—"}</span>
        <span className="participant-build">
          <BuildIcons participant={participant} />
        </span>
        <span className="participant-go">{participant.isSelf ? "你" : "›"}</span>
      </div>
      {open ? (
        <div className="participant-detail">
          <ParticipantDetail participant={participant} />
        </div>
      ) : null}
    </div>
  );
}

interface MatchRowProps {
  match: MatchSummary;
  open: boolean;
  onToggle: () => void;
  onSelectPlayer: (gameName: string, tagLine: string) => void;
}

function MatchRow({ match, open, onToggle, onSelectPlayer }: MatchRowProps) {
  const { aramChampions } = useStaticData();
  const result = RESULT_MAP[match.matchResult] ?? { label: "未知", type: "aborted" as const };
  const championName = aramChampions[String(match.championId)]?.[0] ?? `英雄 ${match.championId}`;
  const self = match.participants.find((p) => p.isSelf);
  const awards = matchAwards(match);
  const badge = awards?.selfIsMvp ? "MVP" : awards?.selfIsSvp ? "SVP" : "";
  const kdaRatio = (match.kills + match.assists) / Math.max(1, match.deaths);
  const hasDetail = match.participants.length > 0;

  const teams = [100, 200].map((teamId) => {
    const members = match.participants.filter((p) => p.teamId === teamId);
    const isBlue = teamId === 100;
    return (
      <div className="team" key={teamId}>
        <p className={`team-title ${isBlue ? "blue" : "red"}`}>{isBlue ? "蓝色方" : "红色方"}</p>
        {members.map((participant) => {
          const memberBadge =
            awards?.mvp === participant ? "MVP" : awards?.svp === participant ? "SVP" : "";
          return (
            <ParticipantRow
              key={`${participant.gameName}#${participant.tagLine}`}
              participant={participant}
              badge={memberBadge}
              onSelectPlayer={onSelectPlayer}
            />
          );
        })}
      </div>
    );
  });

  return (
    <article className={`match${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="match-row"
        aria-expanded={open}
        disabled={!hasDetail}
        onClick={onToggle}
      >
        <span className={`result-chip ${result.type}`}>{result.label}</span>
        <span className="champ">
          <ChampionIcon id={match.championId} size={34} />
          <span className="champ-name">{championName}</span>
          {badge ? <span className={`tag-${badge.toLowerCase()}`}>{badge}</span> : null}
        </span>
        <span className="match-build">
          {self ? <BuildIcons participant={self} /> : <span className="build-empty">—</span>}
        </span>
        <span className="match-kda">
          {match.kills}/{match.deaths}/{match.assists}
          <em>{kdaRatio.toFixed(2)}</em>
        </span>
        <span className="match-num">{self?.performanceScore ?? "—"}</span>
        <span className="match-num muted">{match.avgRating ?? "—"}</span>
        <span className="match-num muted">{formatDuration(match.durationSeconds)}</span>
        <span className="match-time">
          {timeAgo(match.gameCreationTime)}
          <span className="match-caret">›</span>
        </span>
      </button>

      {open && hasDetail ? (
        <div className="match-detail">
          {self ? (
            <div className="self-stats">
              <span>
                伤害 <b>{formatNumber(self.totalDamage)}</b>
              </span>
              <span>
                承伤 <b>{formatNumber(self.totalDamageTaken)}</b>
              </span>
              <span>
                经济 <b>{formatNumber(self.goldEarned)}</b>
              </span>
              <span>
                参团 <b>{pct(self.killParticipation * 100)}</b>
              </span>
              <span>
                伤害转化{" "}
                <b>
                  {self.goldEarned > 0
                    ? pct((self.totalDamage / self.goldEarned) * 100)
                    : "—"}
                </b>
              </span>
              <span>
                评分 <b>{self.performanceScore ?? "—"}</b>
              </span>
            </div>
          ) : null}
          <div className="teams">{teams}</div>
        </div>
      ) : null}
    </article>
  );
}

interface MatchListProps {
  matches: MatchSummary[];
  mvpCount: number;
  svpCount: number;
  onSelectPlayer: (gameName: string, tagLine: string) => void;
}

export default function MatchList({
  matches,
  mvpCount,
  svpCount,
  onSelectPlayer,
}: MatchListProps) {
  const [openIndexes, setOpenIndexes] = useState<Set<number>>(new Set());

  const toggle = (index: number) => {
    setOpenIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="matches">
      <div className="matches-head">
        <h3>最近对局</h3>
        <div className="matches-meta">
          {mvpCount || svpCount ? (
            <span className="award-summary" title="按本局表现评分评选，非官方数据">
              MVP {mvpCount} 次 · SVP {svpCount} 次
            </span>
          ) : null}
          <span className="matches-hint">点击展开十人战绩 · 点击玩家可直接查询</span>
        </div>
      </div>

      {matches.length ? (
        <div className="match-table-head">
          <span>结果</span>
          <span>英雄</span>
          <span>海克斯 / 装备</span>
          <span>KDA</span>
          <span className="num">评分</span>
          <span className="num is-avg">均分</span>
          <span className="num is-duration">时长</span>
          <span className="time">时间</span>
        </div>
      ) : null}

      <div className="match-list">
        {matches.length ? (
          matches.map((match, index) => (
            <MatchRow
              key={`${match.gameCreationTime}-${match.championId}`}
              match={match}
              open={openIndexes.has(index)}
              onToggle={() => toggle(index)}
              onSelectPlayer={onSelectPlayer}
            />
          ))
        ) : (
          <p className="match-empty">暂无最近对局数据</p>
        )}
      </div>
    </div>
  );
}
