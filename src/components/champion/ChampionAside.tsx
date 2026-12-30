import { Card } from "animal-island-ui";
import type { ChampionDetail } from "../../api/types";
import { useStaticData } from "../../data/staticData";
import { gainOf, pct } from "../../lib/format";
import { GainText, TierBadge } from "../common/ui";
import { ItemThumb, SpellThumb } from "../common/icons";
import SkillOrder from "./SkillOrder";

/** 比率转展示文本，缺失时显示短横线 */
const rateText = (value?: number) => (value === undefined ? "—" : pct(value * 100));

export default function ChampionAside({ detail }: { detail: ChampionDetail }) {
  const { aramChampions, champions } = useStaticData();
  const id = detail.champion.id;
  const entry = aramChampions[String(id)];
  const name = entry?.[0] ?? `英雄 ${id}`;
  const icon = entry?.[1];
  const title = champions[String(id)]?.[0];
  const stats = detail.champion.stats;
  const base = stats.winRate;

  const builds = detail.builds.filtered;
  const profile = builds.archetypes[0]?.profiles[0];
  const coreIds = profile?.itemSet.map((item) => item.id) ?? [];
  const summoner = detail.summoners[0];
  const skill = detail.skills[0];

  return (
    <aside className="champion-aside">
      <Card className="cp-profile">
        <div className="cp-hero" data-reveal>
          <span className="cp-portrait">
            {icon ? <img src={icon} alt={name} loading="lazy" /> : <span className="fallback">?</span>}
          </span>
          <div className="cp-hero-text">
            <h2>{name}</h2>
            {title ? <p className="cp-hero-title">{title}</p> : null}
            <div className="cp-hero-rank">
              <span className="cp-rank">#{detail.champion.rank}</span>
              <TierBadge tier={detail.champion.tier} />
            </div>
          </div>
        </div>

        <div className="cp-hero-stats" data-reveal>
          <div>
            <span>胜率</span>
            <strong>{pct(stats.winRate * 100)}</strong>
          </div>
          <div>
            <span>选取率</span>
            <strong>{pct(stats.pickRate * 100)}</strong>
          </div>
        </div>

        <section className="cp-aside-block" data-reveal>
          <h3>最佳核心出装</h3>
          <div className="cp-core">
            {coreIds.length ? (
              coreIds.map((itemId) => <ItemThumb key={itemId} id={itemId} />)
            ) : (
              <span className="cp-empty">暂无</span>
            )}
          </div>
          <p className="cp-aside-rate">
            胜率 <b>{rateText(profile?.winRate)}</b> · 选取率 <b>{rateText(profile?.pickRate)}</b> ·
            收益率 <GainText gain={gainOf(profile?.winRate, base)} />
          </p>
        </section>

        <section className="cp-aside-block" data-reveal>
          <h3>最佳召唤师技能</h3>
          <div className="cp-spells">
            {summoner?.spells.length ? (
              summoner.spells.map((spell) => <SpellThumb key={spell.id} id={spell.id} />)
            ) : (
              <span className="cp-empty">暂无</span>
            )}
          </div>
          <p className="cp-aside-rate">
            胜率 <b>{rateText(summoner?.winRate)}</b> · 选取率 <b>{rateText(summoner?.pickRate)}</b> ·
            收益率 <GainText gain={gainOf(summoner?.winRate, base)} />
          </p>
        </section>

        <section className="cp-aside-block" data-reveal>
          <h3>最佳技能加点</h3>
          <div className="cp-skills">
            {skill ? (
              <SkillOrder championId={id} order={skill.order} />
            ) : (
              <span className="cp-empty">暂无</span>
            )}
          </div>
          <p className="cp-aside-rate">
            胜率 <b>{rateText(skill?.winRate)}</b> · 选取率 <b>{rateText(skill?.pickRate)}</b> ·
            收益率 <GainText gain={gainOf(skill?.winRate, base)} />
          </p>
        </section>
      </Card>
    </aside>
  );
}
