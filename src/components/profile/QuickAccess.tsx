import { Card, Title } from "animal-island-ui";
import { IslandSticker } from "./IslandSticker";
import { useSiteTheme } from "../SiteTheme";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowRightIcon } from "./profileIcons";

const shortcuts = [
  { name: "战绩查询", tab: "search", accent: "#66ffda" },
  { name: "英雄排行", tab: "champions", accent: "#6acbff" },
  { name: "海克斯排行", tab: "augments", accent: "#c29bff" },
  { name: "海克斯概率", tab: "rarity", accent: "#ffd37c" },
  { name: "趣味榜单", tab: "fun", accent: "#ff9968" },
  { name: "装备排行", tab: "items", accent: "#84efba" },
  { name: "音乐坞", tab: "music", accent: "#ff91df" },
] as const;
const patterns = [
  "app-teal",
  "app-blue",
  "purple",
  "app-yellow",
  "app-orange",
  "app-green",
  "app-pink",
] as const;

export function QuickAccess({ onBack }: { onBack: () => void }) {
  const { island } = useSiteTheme();
  return (
    <section className="profile-quick" aria-labelledby="quick-title">
      <div className="quick-heading">
        <div className="profile-kicker" aria-hidden="true">
          QUICK ACCESS
        </div>
        <h2 id="quick-title" tabIndex={-1}>
          {island ? (
            <Title size="large" variant="ribbon" color="app-teal">
              快捷入口
            </Title>
          ) : (
            "快捷入口"
          )}
        </h2>
      </div>
      <nav className="quick-deck" aria-label="快捷入口">
        {shortcuts.map(({ name, tab, accent }, i) => {
          const offset = i - (shortcuts.length - 1) / 2;
          return (
            <div
              className="quick-slot"
              key={tab}
              style={
                {
                  "--tilt": offset * 4 + "deg",
                  "--drop": offset ** 2 * 1.75 + "%",
                  "--glow": accent,
                } as CSSProperties
              }
            >
              <Link
                viewTransition
                className={`quick-card quick-${tab}`}
                to={tab === "music" ? "/music" : "/arenas?tab=" + tab}
              >
                {island ? (
                  <Card className="island-shortcut" pattern={patterns[i]}>
                    <IslandSticker name={tab} />
                  </Card>
                ) : (
                  <span className="quick-art" aria-hidden="true" />
                )}
                <span className="quick-number" aria-hidden="true">
                  0{i + 1}
                </span>
                <span className="quick-label">
                  {name}
                  <ArrowRightIcon />
                </span>
              </Link>
            </div>
          );
        })}
      </nav>
      <button className="profile-jump" onClick={onBack} type="button">
        回到顶部 <ArrowRightIcon />
      </button>
    </section>
  );
}

/** 缩小首页时露出的底层字带和手绘轨迹，均不参与页面交互。 */
export function BackdropType() {
  return (
    <>
      <div className="profile-type" aria-hidden="true">
        <div>XIGUA ✦ HOME ✦ XIGUA ✦ HOME ✦ XIGUA</div>
        <div>PLAY ✦ LISTEN ✦ PLAY ✦ LISTEN ✦ PLAY</div>
      </div>
      <svg className="profile-orbit" viewBox="0 0 1000 500" aria-hidden="true">
        <path pathLength="1" d="M65 391C12 280 435 110 715 74Q944 42 934 129" />
      </svg>
    </>
  );
}

export function Orbit() {
  return (
    <svg className="profile-orbit" viewBox="0 0 1000 500" aria-hidden="true">
      <path pathLength="1" d="M934 129C916 252 475 394 253 422C84 443 16 418 96 358" />
      <path pathLength="1" d="M868 275l-11 79 47-99-83 77 95-15" />
    </svg>
  );
}
