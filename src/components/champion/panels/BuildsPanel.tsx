import { Fragment } from "react";
import { Card } from "animal-island-ui";
import type { ChampionDetail } from "../../../api/types";
import { ARCHETYPE_LABEL } from "../../../lib/constants";
import { formatNumber, gainOf, pct } from "../../../lib/format";
import { ItemIcon, ItemThumb } from "../../common/icons";
import { GainText } from "../../common/ui";

/** 构筑 Tab：不同流派的出装路线 */
export default function BuildsPanel({ detail }: { detail: ChampionDetail }) {
  const archetypes = detail.builds.filtered.archetypes.slice(0, 3);
  const base = detail.champion.stats.winRate;

  if (!archetypes.length) return <p className="cp-empty">暂无出装数据</p>;

  return (
    <div className="cp-panel cp-builds">
      {archetypes.map((arch) => (
        <Card key={arch.key} className="cp-build">
          <header className="cp-build-head">
            <b>{ARCHETYPE_LABEL[arch.key] ?? arch.key}</b>
            <span>
              胜率 {pct(arch.winRate * 100)} · 选取率 {pct(arch.pickRate * 100)} · 样本{" "}
              {formatNumber(arch.sampleCount)} 场
            </span>
          </header>

          {arch.profiles.slice(0, 3).map((profile) => {
            const route = profile.routes[0];
            const order = route?.purchaseOrder ?? [];
            const boots = route?.boots.find((entry) => entry.item.id)?.item.id;
            const later = (route?.laterItems ?? []).slice(0, 4).map((entry) => entry.item.id);

            return (
              <div className="cp-build-profile" key={profile.rank}>
                <div className="cp-build-core">
                  {profile.itemSet.map((item, index) => (
                    <ItemThumb key={`${item.id}-${index}`} id={item.id} size={38} />
                  ))}
                </div>

                <div className="cp-build-route">
                  <span className="cp-route-label">顺序</span>
                  {order.map((item, index) => (
                    <Fragment key={item.id}>
                      {index > 0 ? <span className="cp-arrow">›</span> : null}
                      <ItemIcon id={item.id} size={24} />
                    </Fragment>
                  ))}
                  {boots ? (
                    <>
                      <span className="cp-route-label">鞋</span>
                      <ItemIcon id={boots} size={24} />
                    </>
                  ) : null}
                  {later.length ? (
                    <>
                      <span className="cp-route-label">后续</span>
                      {later.map((id, index) => (
                        <ItemIcon key={`${id}-${index}`} id={id} size={24} />
                      ))}
                    </>
                  ) : null}
                </div>

                <div className="cp-build-meta">
                  胜率 <b>{pct(profile.winRate * 100)}</b>
                  <br />
                  选取率 <b>{pct(profile.pickRate * 100)}</b>
                  <br />
                  收益率 <GainText gain={gainOf(profile.winRate, base)} />
                </div>
              </div>
            );
          })}
        </Card>
      ))}
    </div>
  );
}
