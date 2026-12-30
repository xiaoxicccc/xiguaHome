import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, NoData, Skeleton } from "animal-island-ui";
import { fetchChampionRoster, fetchRanking } from "../api/client";
import type {
  ChampionRanking,
  ChampionRole,
  ChampionRosterEntry,
  ChampionRosterPayload,
  RankingPayload,
} from "../api/types";
import { FilterChip, SourceNote, TierBadge } from "../components/common/ui";
import { CHAMPION_ALIASES } from "../lib/championAliases";
import { PAGE_SIZE, TIERS } from "../lib/constants";
import { pct } from "../lib/format";
import "../styles/champions.css";

interface ChampionBoardData {
  ranking: RankingPayload<ChampionRanking>;
  roster: ChampionRosterPayload;
}

// 排行与名册在当前版本内不变，返回页面时复用
let boardCache: ChampionBoardData | null = null;

function AllRolesIcon() {
  return (
    <span className="champ-all-icon" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

interface RoleFilterButtonProps {
  role: ChampionRole | null;
  active: boolean;
  onSelect: () => void;
}

/** 全部职业 / 单个职业图标筛选按钮，左侧矩阵与右侧筛选共用 */
function RoleFilterButton({ role, active, onSelect }: RoleFilterButtonProps) {
  const label = role ? role.name : "全部职业";
  return (
    <button
      type="button"
      className={`champ-role-btn${active ? " is-active" : ""}`}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onSelect}
    >
      {role ? role.name : <AllRolesIcon />}
    </button>
  );
}

export default function ChampionsPage() {
  const [board, setBoard] = useState<ChampionBoardData | null>(boardCache);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!board);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState("");
  const [tier, setTier] = useState("ALL");
  const [role, setRole] = useState("ALL");
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    if (board) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.all([
      fetchRanking("champion", controller.signal),
      fetchChampionRoster(controller.signal),
    ])
      .then(([ranking, roster]) => {
        const next = { ranking, roster };
        boardCache = next;
        setBoard(next);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "排行数据暂时不可用");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [board, reloadKey]);

  const rosterById = useMemo(() => {
    const map = new Map<number, ChampionRosterEntry>();
    board?.roster.champions.forEach((item) => map.set(item.id, item));
    return map;
  }, [board]);

  const roster = board?.roster.champions ?? [];
  const roles = board?.roster.roles ?? [];

  // 左侧头像矩阵只按分路筛选
  const rosterFiltered = useMemo(
    () => roster.filter((item) => role === "ALL" || item.roles.includes(role)),
    [roster, role],
  );

  const entries = useMemo(() => {
    const rows = board?.ranking.data.rows ?? [];
    const keyword = query.trim().toLowerCase();
    const match = (text: string) => !keyword || text.toLowerCase().includes(keyword);
    return rows
      .map((row) => {
        const meta = rosterById.get(row.id);
        return {
          id: row.id,
          rank: row.rank,
          tier: row.tier,
          winRate: row.winRate,
          pickRate: row.pickRate,
          name: meta?.name ?? `英雄 ${row.id}`,
          title: meta?.title ?? "",
          icon: meta?.icon ?? "",
          roles: meta?.roles ?? [],
        };
      })
      .filter(
        (entry) =>
          (tier === "ALL" || entry.tier === tier) &&
          (role === "ALL" || entry.roles.includes(role)) &&
          (match(entry.name) ||
            match(entry.title) ||
            (CHAMPION_ALIASES[entry.name] ?? []).some(match)),
      );
  }, [board, rosterById, query, tier, role]);

  const visible = entries.slice(0, limit);
  const rest = entries.length - visible.length;

  const selectRole = (next: string) => {
    setRole(next);
    setLimit(PAGE_SIZE);
  };

  const resetFilters = () => {
    setQuery("");
    setTier("ALL");
    setRole("ALL");
    setLimit(PAGE_SIZE);
  };

  const retry = () => {
    boardCache = null;
    setBoard(null);
    setReloadKey((key) => key + 1);
  };

  const dataDate = board?.ranking.dataDate ?? board?.roster.dataDate ?? "";
  const version = board?.roster.version ?? "";

  return (
    <div className="champions-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">英雄排行</h1>
          <p className="page-sub">
            汇总各个职业及不同梯队的英雄胜率，轻松对比和挑选当前版本的高胜率英雄选择。
          </p>
        </div>
        <span className="page-badge">ARAMKit 聚合数据</span>
      </div>

      {loading ? (
        <div className="champ-layout">
          <Card className="champ-skeleton-card">
            <div className="skeleton-stack">
              <Skeleton variant="rect" heightValue={44} />
              <div className="champ-skeleton-grid">
                {Array.from({ length: 15 }).map((_, index) => (
                  <Skeleton key={index} variant="rect" heightValue={58} />
                ))}
              </div>
            </div>
          </Card>
          <div className="champ-main">
            <Card className="champ-skeleton-card">
              <div className="skeleton-stack">
                <Skeleton variant="rect" heightValue={44} />
                <Skeleton variant="rect" heightValue={40} />
              </div>
            </Card>
            <Card className="champ-skeleton-card">
              <div className="skeleton-stack">
                {Array.from({ length: 6 }).map((_, index) => (
                  <Skeleton key={index} variant="rect" heightValue={56} />
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {!loading && error ? (
        <Card className="champ-state-card">
          <NoData
            variant="default"
            title="排行数据加载失败"
            description={error}
            bordered
            extra={<Button onClick={retry}>重新加载</Button>}
          />
        </Card>
      ) : null}

      {!loading && !error && board ? (
        <div className="champ-layout">
          <aside className="champ-roster" aria-label="英雄头像矩阵">
            <div className="champ-role-bar" role="group" aria-label="按分路筛选左侧英雄">
              <RoleFilterButton
                role={null}
                active={role === "ALL"}
                onSelect={() => selectRole("ALL")}
              />
              {roles.map((item) => (
                <RoleFilterButton
                  key={item.key}
                  role={item}
                  active={role === item.key}
                  onSelect={() => selectRole(item.key)}
                />
              ))}
            </div>
            <div className="champ-roster-grid">
              {rosterFiltered.map((item) => (
                <Link
                  viewTransition
                  key={item.id}
                  to={`/champion/${item.id}`}
                  className="champ-tile"
                  title={`${item.name} · ${item.title}`}
                >
                  <img src={item.icon} alt={item.name} loading="lazy" draggable={false} />
                  <strong>{item.name}</strong>
                </Link>
              ))}
              {!rosterFiltered.length ? <p className="champ-roster-empty">该分路暂无英雄</p> : null}
            </div>
          </aside>

          <div className="champ-main">
            <section className="champ-filters" aria-label="英雄筛选">
              <label className="champ-field-label" htmlFor="champ-search">
                查找英雄
              </label>
              <div className="champ-search-row">
                <input
                  id="champ-search"
                  className="champ-search-input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                  placeholder="搜索英雄、称号或外号…"
                  autoComplete="off"
                />
                <button type="button" className="champ-reset" onClick={resetFilters}>
                  重置筛选
                </button>
              </div>

              <div className="champ-filter-groups">
                <div className="champ-filter-group" role="group" aria-label="按梯队筛选">
                  <span className="champ-field-label">梯队</span>
                  <div className="champ-chip-row">
                    {[["ALL", "全梯队"], ...TIERS.map((item) => [item, item])].map(
                      ([value, label]) => (
                        <FilterChip
                          key={value}
                          active={tier === value}
                          onClick={() => {
                            setTier(value);
                            setLimit(PAGE_SIZE);
                          }}
                        >
                          {label}
                        </FilterChip>
                      ),
                    )}
                  </div>
                </div>

                <div className="champ-filter-group" role="group" aria-label="按职业筛选">
                  <span className="champ-field-label">职业</span>
                  <div className="champ-chip-row">
                    <RoleFilterButton
                      role={null}
                      active={role === "ALL"}
                      onSelect={() => selectRole("ALL")}
                    />
                    {roles.map((item) => (
                      <RoleFilterButton
                        key={item.key}
                        role={item}
                        active={role === item.key}
                        onSelect={() => selectRole(item.key)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="champ-rank-card" aria-label="英雄胜率排行榜">
              <div className="rank-count">
                共 {entries.length} 位英雄
                {version ? ` · v${version}` : ""}
                {dataDate ? ` · 数据日期 ${dataDate}` : ""}
              </div>
              <div className="champ-list-head">
                <span>
                  排名 <i aria-hidden="true">↑</i>
                </span>
                <span>英雄</span>
                <span className="is-center">梯队</span>
                <span className="is-right">胜率</span>
                <span className="is-right">选取率</span>
              </div>

              {visible.length ? (
                <div className="champ-list">
                  {visible.map((entry) => (
                    <Link
                      viewTransition
                      key={entry.id}
                      to={`/champion/${entry.id}`}
                      className="champ-row"
                    >
                      <span className="champ-row-rank">#{entry.rank}</span>
                      <span className="champ-row-hero">
                        <img
                          className="champ-row-avatar"
                          src={entry.icon}
                          alt=""
                          loading="lazy"
                          draggable={false}
                        />
                        <span className="champ-row-names">
                          <strong>{entry.name}</strong>
                          {entry.title ? <small>{entry.title}</small> : null}
                        </span>
                      </span>
                      <span className="is-center">
                        <TierBadge tier={entry.tier} />
                      </span>
                      <span className="champ-row-metric">
                        <strong>{pct(entry.winRate * 100)}</strong>
                        <small>胜率</small>
                      </span>
                      <span className="champ-row-metric">
                        <strong>{pct(entry.pickRate * 100)}</strong>
                        <small>选取率</small>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <NoData
                  variant="search"
                  title="没有符合条件的英雄"
                  bordered
                  extra={<Button onClick={resetFilters}>清空筛选</Button>}
                />
              )}

              {rest > 0 ? (
                <Button
                  type="dashed"
                  block
                  className="rank-more"
                  onClick={() => setLimit((value) => value + PAGE_SIZE)}
                >
                  加载更多（还有 {rest} 位英雄）
                </Button>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}

      <SourceNote>排行数据来自 ARAMKit 公开聚合统计，非官方数据，样本量与胜率仅供参考。</SourceNote>
    </div>
  );
}
