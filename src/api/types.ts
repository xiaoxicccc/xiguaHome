/* 上游 AramKit 接口的数据结构，字段与真实返回保持一致 */

export interface Participant {
  gameName: string;
  tagLine: string;
  teamId: number;
  isSelf: boolean;
  championId: number;
  kills: number;
  deaths: number;
  assists: number;
  killParticipation: number;
  totalDamage: number;
  totalDamageTaken: number;
  damageSelfMitigated: number;
  totalHealsOnTeammates: number;
  totalDamageShieldedOnTeammates: number;
  timeCCingOthers: number;
  goldEarned: number;
  totalMinionsKilled: number;
  rating: number;
  performanceScore: number;
  item0: number;
  item1: number;
  item2: number;
  item3: number;
  item4: number;
  item5: number;
  augment0: number;
  augment1: number;
  augment2: number;
  augment3: number;
}

export interface MatchSummary {
  gameCreationTime: string;
  matchResult: number;
  championId: number;
  durationSeconds: number;
  kills: number;
  deaths: number;
  assists: number;
  avgRating?: number;
  blueAvgRating?: number;
  redAvgRating?: number;
  participants: Participant[];
}

export interface PlayerData {
  gameName: string;
  tagLine: string;
  platformId: string;
  rating: number;
  ratingType: string;
  marginOfError: number;
  remoteLastMatchTime: string;
  /** 上游没有可统计对局时返回 null */
  performanceScore: number | null;
  /** 上游返回的是评价短语数组，无对局时为 null */
  performanceComment: string[] | null;
  matches: MatchSummary[];
}

export interface PlayerResponse {
  code: number;
  message?: string;
  data?: PlayerData;
}

export interface RankRow {
  id: number;
  rank: number;
  tier: string;
  sampleCount: number;
  winRate: number;
  pickRate: number;
  /** 仅海克斯排行返回 */
  availableStages?: number[];
}

export interface ChampionRanking {
  rows: RankRow[];
}

export interface ChampionRole {
  key: string;
  name: string;
  icon: string;
}

export interface ChampionRosterEntry {
  id: number;
  name: string;
  title: string;
  icon: string;
  roles: string[];
}

export interface ChampionRosterPayload {
  dataDate: string;
  version: string;
  roles: ChampionRole[];
  champions: ChampionRosterEntry[];
}

export interface AugmentRanking {
  all: RankRow[];
  stages: Record<string, RankRow[]>;
}

export interface ItemRanking {
  all: RankRow[];
  roles: Record<string, { all: RankRow[] }>;
  slots: Record<string, RankRow[]>;
}

export interface RankingPayload<T> {
  data: T;
  dataDate: string;
}

/* ---------- 海克斯稀有度概率 ---------- */

export type AugmentRarity = "silver" | "gold" | "prismatic";

export interface AugmentRarityRow {
  rarity: AugmentRarity;
  sampleCount: number;
  probability: number;
}

export interface AugmentRarityStage {
  sampleCount: number;
  rows: AugmentRarityRow[];
}

export interface AugmentRarityTransition {
  rarity: AugmentRarity;
  sampleCount: number;
  next: AugmentRarityRow[];
}

export interface AugmentRaritySequence {
  rarities: AugmentRarity[];
  sampleCount: number;
  probability: number;
}

export interface AugmentRarityStats {
  stages: Record<string, AugmentRarityStage>;
  transitions: Record<string, { sampleCount: number; rows: AugmentRarityTransition[] }>;
  sequences: { sampleCount: number; rows: AugmentRaritySequence[] };
}

export interface AugmentRarityPayload {
  data: AugmentRarityStats;
  dataDate: string;
  version: string;
}

/* ---------- 趣味榜单 ---------- */

export interface FunChampionRow {
  rank: number;
  championId: number;
  sampleCount: number;
  pickRate: number;
  winRate?: number;
  baselineWinRate?: number;
  delta?: number;
  blueWinRate?: number;
  redWinRate?: number;
  mapVariantId?: number;
  damageToChampions?: number;
  durability?: number;
  allySustain?: number;
  turretDamage?: number;
  multikills?: number;
}

export interface AugmentSynergyRow {
  rank: number;
  augmentIds: number[];
  sampleCount: number;
  pickRate: number;
  winRate: number;
  baselineWinRate: number;
  delta: number;
}

export interface ChampionDuoRow {
  rank: number;
  championIds: number[];
  sampleCount: number;
  pickRate: number;
  winRate: number;
  baselineWinRate: number;
  delta: number;
}

export interface ChampionCounterRow {
  rank: number;
  winnerChampionId: number;
  loserChampionId: number;
  sampleCount: number;
  pickRate: number;
  winRate: number;
  baselineWinRate: number;
  delta: number;
}

export interface FunStatsGroup<T> {
  rows: T[];
}

export interface FunStats {
  hiddenGems: FunStatsGroup<FunChampionRow>;
  popularTraps: FunStatsGroup<FunChampionRow>;
  damageKings: FunStatsGroup<FunChampionRow>;
  tankKings: FunStatsGroup<FunChampionRow>;
  battleMedics: FunStatsGroup<FunChampionRow>;
  towerBreakers: FunStatsGroup<FunChampionRow>;
  multikillMagnets: FunStatsGroup<FunChampionRow>;
  sideSensitive: FunStatsGroup<FunChampionRow>;
  mapSpecialists: FunStatsGroup<FunChampionRow>;
  shortGameSpecialists: FunStatsGroup<FunChampionRow>;
  longGameSpecialists: FunStatsGroup<FunChampionRow>;
  augmentSoulmates: FunStatsGroup<AugmentSynergyRow>;
  bestDuos: FunStatsGroup<ChampionDuoRow>;
  worstDuos: FunStatsGroup<ChampionDuoRow>;
  strongestCounters: FunStatsGroup<ChampionCounterRow>;
}

export interface FunStatsPayload {
  data: FunStats;
  dataDate: string;
  version: string;
}

/* ---------- 英雄详情 ---------- */

export interface ChampionStats {
  sampleCount: number;
  winRate: number;
  pickRate: number;
  blueWinRate: number;
  redWinRate: number;
  kda: number;
  kills: number;
  deaths: number;
  assists: number;
  damageToChampions: number;
  physicalDamageToChampions: number;
  magicDamageToChampions: number;
  trueDamageToChampions: number;
  damageDealtToTurrets: number;
  damageTaken: number;
  damageSelfMitigated: number;
  healsOnTeammates: number;
  damageShieldedOnTeammates: number;
  timeCcingOthers: number;
  goldEarned: number;
  cs: number;
  killParticipation: number;
  damageShare: number;
  gameDuration: number;
  multikills: number;
  damageGoldEfficiency: number;
}

export interface SummonerRow {
  rank: number;
  spells: { id: number }[];
  sampleCount: number;
  pickRate: number;
  winRate: number;
}

export interface SkillRow {
  rank: number;
  order: string;
  sampleCount: number;
  pickRate: number;
  winRate: number;
}

export interface AugmentRow {
  id: number;
  rank: number;
  tier: string;
  sampleCount: number;
  pickRate: number;
  winRate: number;
  availableStages: number[];
}

export interface ComboRow {
  rank: number;
  augmentIds: number[];
  sampleCount: number;
  pickRate: number;
  winRate: number;
}

interface StatRowBase {
  rank: number;
  id: number;
  sampleCount: number;
  pickRate: number;
  winRate: number;
}

/** 装备与某个海克斯同时出场时的联动数据 */
export interface SynergyStat {
  id: number;
  sampleCount: number;
  pickRate: number;
  winRate: number;
  synergyDelta: number;
  slot: number;
}

export interface ItemStatRow extends StatRowBase {
  augmentSpecific?: SynergyStat[];
}

export interface ItemBag {
  sampleCount: number;
  pickRate: number;
  all: ItemStatRow[];
  slots: Record<string, ItemStatRow[]>;
}

interface ItemRef {
  id: number;
}

export interface BuildRoute {
  rank: number;
  sampleCount: number;
  purchaseOrder: ItemRef[];
  pickRate: number;
  winRate: number;
  starters: { items: ItemRef[] }[];
  boots: { item: ItemRef }[];
  laterItems: { item: ItemRef }[];
}

export interface BuildProfile {
  rank: number;
  sampleCount: number;
  itemSet: ItemRef[];
  pickRate: number;
  winRate: number;
  routeCoverageRate: number;
  routes: BuildRoute[];
}

export interface BuildArchetype {
  key: string;
  rank: number;
  sampleCount: number;
  pickRate: number;
  winRate: number;
  profiles: BuildProfile[];
}

export interface BuildBag {
  sampleCount: number;
  pickRate: number;
  archetypes: BuildArchetype[];
}

export interface ChampionDetail {
  champion: {
    id: number;
    rank: number;
    tier: string;
    stats: ChampionStats;
  };
  summoners: SummonerRow[];
  skills: SkillRow[];
  augments: { all: AugmentRow[]; stages: Record<string, AugmentRow[]> };
  augmentCombinations: Record<string, ComboRow>;
  items: { filtered: ItemBag; unfiltered: ItemBag };
  builds: { filtered: BuildBag; unfiltered: BuildBag };
}

/* ---------- 音乐坞 ---------- */

export interface MusicSourceMeta {
  key: string;
  name: string;
  short: string;
  accent: string;
  note: string;
}

export interface MusicTrack {
  uid: string;
  source: string;
  sourceId: string;
  title: string;
  artists: string[];
  album: string;
  duration: number;
  cover: string;
  qualities: string[];
}

export interface MusicSourceResult extends MusicSourceMeta {
  tracks: MusicTrack[];
  count: number;
  hasMore: boolean;
  ms: number;
  error: string;
}

export interface MusicSearchResult {
  keyword: string;
  page: number;
  results: MusicSourceResult[];
  total: number;
  ms: number;
}

export interface MusicLyrics {
  lrc: string;
  translated: string;
  source: string;
  matched: boolean;
}
