import { useSiteTheme } from "../components/SiteTheme";
import { useBubbles } from "../components/profile/useBubbles";
import { Background, Button, Card, Switch, Typewriter } from "animal-island-ui";
import { IslandSticker, StickerField } from "../components/profile/IslandSticker";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowRightIcon, FireworkIcon, RefreshIcon } from "../components/profile/profileIcons";
import { useFireworks } from "../components/profile/useFireworks";
import { BackdropType, Orbit, QuickAccess } from "../components/profile/QuickAccess";
import { useProfileMotion } from "../components/profile/useProfileMotion";
import SiteHeader, { APP_ENTRIES } from "../components/profile/SiteHeader";
import type { useSiteMotion } from "../hooks/useSiteMotion";
import rooftop from "../assets/profile/rooftop.webp";
import title from "../assets/profile/title.webp";
import "../styles/profile.css";
import "../styles/profile-motion.css";

interface Hitokoto {
  text: string;
  from: string;
}

const LOCAL_QUOTES: Hitokoto[] = [
  { text: "愿你今天的大乱斗，把把都是天胡开局。", from: "西瓜的家" },
  { text: "输赢看淡，下一把照样冲。", from: "西瓜的家" },
  { text: "海克斯乱斗，快乐才是第一羁绊。", from: "西瓜的家" },
];

function DailyQuote({ typewriter }: { typewriter: boolean }) {
  const [quote, setQuote] = useState(LOCAL_QUOTES[0]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    fetch("/api/hitokoto", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data: Hitokoto = await res.json();
        if (!controller.signal.aborted && data.text) setQuote(data);
      })
      .catch(() => {
        /* 保留本地句子 */
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [index]);

  function refresh() {
    const next = (index + 1) % LOCAL_QUOTES.length;
    setIndex(next);
    setQuote(LOCAL_QUOTES[next]);
  }

  return (
    <button className="profile-quote" type="button" onClick={refresh} title="点击换一句">
      <span key={quote.text} className="profile-verse" aria-live="polite">
        {typewriter ? <Typewriter speed={42}>{quote.text}</Typewriter> : quote.text}
      </span>
      <span className="profile-author">
        {quote.from && <span>—— {quote.from}</span>}
        <RefreshIcon />
      </span>
    </button>
  );
}

function trackLight(event: PointerEvent<HTMLAnchorElement>) {
  if (event.pointerType !== "mouse") return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--x", `${event.clientX - rect.left}px`);
  card.style.setProperty("--y", `${event.clientY - rect.top}px`);
}

function AppEntries({ motion }: { motion: boolean }) {
  const { island } = useSiteTheme();
  return (
    <section className="profile-entries" aria-label="应用中心">
      {APP_ENTRIES.map(({ to, name, label, desc, action, icon: Icon, art, tone }) => (
        <Link
          viewTransition
          key={to}
          to={to}
          className={`profile-entry profile-entry-${tone}`}
          onPointerMove={motion ? trackLight : undefined}
        >
          {island ? (
            <Card
              pattern={tone === "arena" ? "app-yellow" : "app-pink"}
              className="island-entry-art"
            >
              <IslandSticker name={tone === "arena" ? "arena" : "music"} />
            </Card>
          ) : (
            <img src={art} alt="" draggable="false" />
          )}
          <span className="profile-category">
            <Icon />
            {label}
          </span>
          <h2>{name}</h2>
          <span className="profile-description">{desc}</span>
          <span className="profile-action">
            {action}
            <ArrowRightIcon />
          </span>
        </Link>
      ))}
    </section>
  );
}

export default function ProfilePage() {
  const { motion, changeMotion } = useOutletContext<ReturnType<typeof useSiteMotion>>();
  const page = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const { island } = useSiteTheme();
  const fireworks = useFireworks(sky, motion && !island);
  const bubbles = useBubbles(sky, motion && island);
  const launch = island ? bubbles : fireworks;
  useProfileMotion(page, motion, island);

  function jump(toDeck: boolean) {
    const target = page.current?.querySelector<HTMLElement>(
      toDeck ? "#quick-title" : ".profile-logo",
    );
    target?.focus({ preventScroll: true });
    const top = toDeck ? page.current?.querySelector<HTMLElement>(".profile-quick")?.offsetTop : 0;
    window.scrollTo({ top, behavior: motion ? "smooth" : "instant" });
  }

  return (
    <div ref={page} className="profile-page" data-motion={motion}>
      {island && <Background className="island-wallpaper" aria-hidden="true" />}
      <div className="profile-reel">
        <div className="profile-camera">
          {motion && <BackdropType />}
          <div className="profile-cover">
            <SiteHeader />
            <main>
              <section
                className="profile-stage"
                aria-label="西瓜的家"
                onClick={(event) => {
                  if (event.target !== event.currentTarget) return;
                  launch(event.nativeEvent.offsetX, event.nativeEvent.offsetY);
                }}
              >
                {island ? (
                  <Background type="dots-dark-green" className="profile-scene" aria-hidden="true">
                    <StickerField />
                  </Background>
                ) : (
                  <div className="profile-scene" aria-hidden="true">
                    <img src={rooftop} alt="" fetchPriority="high" />
                    {motion && (
                      <div className="profile-meteors">
                        <i />
                        <i />
                        <i />
                      </div>
                    )}
                  </div>
                )}
                {motion && (
                  <canvas
                    key={island ? "day" : "night"}
                    className="profile-fireworks"
                    ref={sky}
                    aria-hidden="true"
                  />
                )}
                <div className="profile-intro">
                  <div className="profile-kicker" aria-hidden="true">
                    <span>
                      {Array.from(island ? "XIGUA HOME" : "WELCOME HOME", (char, i) => (
                        <i key={i}>{char}</i>
                      ))}
                    </span>
                  </div>
                  <h1>
                    {island ? (
                      <span className="island-wordmark">
                        {Array.from("西瓜的家", (char) => (
                          <span key={char}>{char}</span>
                        ))}
                      </span>
                    ) : (
                      <img src={title} alt="西瓜的家" fetchPriority="high" />
                    )}
                    {motion && !island && (
                      <span className="profile-glyphs" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </h1>
                  <DailyQuote typewriter={island && motion} />
                </div>
              </section>
              <AppEntries motion={motion} />
            </main>
            <div className="profile-footer">
              <small>
                © {new Date().getFullYear()} 西瓜的家
                <span>非官方粉丝作品 · 数据来自 AramKit 公开接口</span>
              </small>
              <div className="profile-effects">
                <button type="button" className="profile-jump" onClick={() => jump(true)}>
                  快捷入口 <ArrowRightIcon />
                </button>
                {island ? (
                  <>
                    {motion && <Button onClick={() => launch()}>吹泡泡</Button>}
                    <label className="island-motion">
                      动态效果{" "}
                      <Switch
                        checked={motion}
                        size="small"
                        aria-label="动态效果"
                        onChange={changeMotion}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    {motion && (
                      <button type="button" onClick={() => launch()}>
                        <FireworkIcon />
                        放烟花
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={motion}
                      onClick={() => changeMotion(!motion)}
                    >
                      动态效果
                      <span className="profile-switch" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
          {motion && <Orbit />}
        </div>
      </div>
      <QuickAccess onBack={() => jump(false)} />
    </div>
  );
}
