import type { MatchSummary, Participant } from "../api/types";

export const WIN_RESULTS = new Set([0, 2, 4]);
export const LOSS_RESULTS = new Set([1, 3, 5]);

export const RESULT_MAP: Record<number, { label: string; type: "win" | "loss" | "aborted" }> = {
  0: { label: "胜利", type: "win" },
  1: { label: "失败", type: "loss" },
  2: { label: "投降胜", type: "win" },
  3: { label: "投降负", type: "loss" },
  4: { label: "提前胜", type: "win" },
  5: { label: "提前负", type: "loss" },
  6: { label: "重开", type: "aborted" },
};

export interface PlayerSummary {
  total: number;
  wins: number;
  losses: number;
  kills: number;
  deaths: number;
  assists: number;
  played: number;
  winRate: number;
  kda: number;
  avgConversion: number;
  avgDuration: number;
  avgShares: { damage: number; taken: number; gold: number; kp: number };
}

/** 汇总玩家最近对局的整体表现 */
export function summarize(matches: MatchSummary[]): PlayerSummary {
  const stats = {
    total: matches.length,
    wins: 0,
    losses: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    duration: 0,
    conversionSum: 0,
    conversionCount: 0,
    shares: { damage: 0, taken: 0, gold: 0, kp: 0 },
    shareCount: 0,
    kpCount: 0,
  };

  for (const match of matches) {
    if (WIN_RESULTS.has(match.matchResult)) stats.wins += 1;
    else if (LOSS_RESULTS.has(match.matchResult)) stats.losses += 1;

    stats.kills += match.kills || 0;
    stats.deaths += match.deaths || 0;
    stats.assists += match.assists || 0;
    stats.duration += match.durationSeconds || 0;

    const self = match.participants.find((p) => p.isSelf);
    if (!self) continue;

    const team = match.participants.filter((p) => p.teamId === self.teamId);
    const teamTotal = (key: keyof Participant) =>
      team.reduce((sum, p) => sum + (Number(p[key]) || 0), 0);
    const addShare = (key: keyof Participant, field: keyof typeof stats.shares) => {
      const total = teamTotal(key);
      if (total > 0 && Number.isFinite(Number(self[key]))) {
        stats.shares[field] += Number(self[key]) / total;
      }
    };
    addShare("totalDamage", "damage");
    addShare("totalDamageTaken", "taken");
    addShare("goldEarned", "gold");
    stats.shareCount += 1;

    // 伤害转化率：造成的伤害 / 获得的经济
    if (self.goldEarned > 0 && Number.isFinite(self.totalDamage)) {
      stats.conversionSum += self.totalDamage / self.goldEarned;
      stats.conversionCount += 1;
    }

    if (Number.isFinite(self.killParticipation)) {
      stats.shares.kp += self.killParticipation;
      stats.kpCount += 1;
    }
  }

  const played = stats.wins + stats.losses;
  const avg = (sum: number, count: number) => (count > 0 ? sum / count : NaN);
  return {
    total: stats.total,
    wins: stats.wins,
    losses: stats.losses,
    kills: stats.kills,
    deaths: stats.deaths,
    assists: stats.assists,
    played,
    winRate: played > 0 ? (stats.wins / played) * 100 : NaN,
    kda: (stats.kills + stats.assists) / Math.max(1, stats.deaths),
    avgConversion: avg(stats.conversionSum, stats.conversionCount) * 100,
    avgDuration: avg(stats.duration, stats.total),
    avgShares: {
      damage: avg(stats.shares.damage, stats.shareCount) * 100,
      taken: avg(stats.shares.taken, stats.shareCount) * 100,
      gold: avg(stats.shares.gold, stats.shareCount) * 100,
      kp: avg(stats.shares.kp, stats.kpCount) * 100,
    },
  };
}

export interface MatchAwards {
  mvp: Participant;
  svp: Participant;
  selfIsMvp?: boolean;
  selfIsSvp?: boolean;
}

/** 按本局表现评分选出胜方 MVP 与败方 SVP */
export function matchAwards(match: MatchSummary): MatchAwards | null {
  const self = match.participants.find((p) => p.isSelf);
  if (!self || match.matchResult === 6) return null;

  const winTeam = WIN_RESULTS.has(match.matchResult)
    ? self.teamId
    : self.teamId === 100
      ? 200
      : 100;
  const topOf = (teamId: number) =>
    match.participants
      .filter((p) => p.teamId === teamId && Number.isFinite(p.performanceScore))
      .reduce<Participant | null>(
        (best, p) => (!best || p.performanceScore > best.performanceScore ? p : best),
        null,
      );

  const mvp = topOf(winTeam);
  const svp = topOf(winTeam === 100 ? 200 : 100);
  if (!mvp || !svp) return null;
  return { mvp, svp, selfIsMvp: mvp === self, selfIsSvp: svp === self };
}

export interface SideStats {
  blue: number;
  red: number;
  blueWins: number;
  redWins: number;
}

/** 统计红蓝双方的场次与胜率，用于战绩海报 */
export function sideStats(matches: MatchSummary[]): SideStats {
  const result: SideStats = { blue: 0, red: 0, blueWins: 0, redWins: 0 };
  for (const match of matches) {
    if (match.matchResult === 6) continue;
    const self = match.participants.find((p) => p.isSelf);
    if (!self) continue;
    const win = WIN_RESULTS.has(match.matchResult);
    if (self.teamId === 100) {
      result.blue += 1;
      if (win) result.blueWins += 1;
    } else if (self.teamId === 200) {
      result.red += 1;
      if (win) result.redWins += 1;
    }
  }
  return result;
}
