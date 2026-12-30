import { useSiteTheme } from "../SiteTheme";
import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { FullscreenIcon, MelonIcon, WeatherIcon, SwordsIcon, SoundWaveIcon } from "./profileIcons";
import { fetchWeather, type WeatherInfo } from "../../lib/weather";
import arena from "../../assets/profile/arena.webp";
import headphones from "../../assets/profile/headphones.webp";
export const APP_ENTRIES = [
  {
    to: "/arenas",
    name: "海克斯大乱斗",
    label: "ARAM MAYHEM",
    desc: "战绩查询 · 隐藏分 · 英雄排行",
    action: "查询战绩",
    icon: SwordsIcon,
    art: arena,
    tone: "arena",
  },
  {
    to: "/music",
    name: "音乐坞",
    label: "MUSIC DOCK",
    desc: "多源搜索 · 无损音质 · 沉浸歌词",
    action: "去听音乐",
    icon: SoundWaveIcon,
    art: headphones,
    tone: "music",
  },
];

function LocationWeather() {
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchWeather()
      .then((info) => {
        if (alive) setWeather(info);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <span
      className="profile-weather"
      title={
        weather
          ? `${weather.city} ${weather.text} ${weather.windDirection}风 ${weather.windPower} 级`
          : undefined
      }
    >
      <WeatherIcon text={weather?.text} />
      {weather ? (
        <>
          <span>{weather.city}</span>
          <span className="profile-conditions">{weather.text}</span>
          <span>{weather.temperature}°C</span>
        </>
      ) : failed ? (
        "天气暂不可用"
      ) : (
        "获取天气中"
      )}
    </span>
  );
}

function LocalClock() {
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setDate(new Date()), 10000);
    return () => window.clearInterval(timer);
  }, []);
  const day = date.toLocaleDateString("zh-CN", { month: "long", day: "numeric" });
  const weekday = date.toLocaleDateString("zh-CN", { weekday: "short" });
  const time = date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <time
      className="profile-clock"
      dateTime={date.toISOString()}
      title={date.toLocaleDateString("zh-CN") + " " + weekday}
    >
      <span>
        {day} {weekday}
      </span>
      <b>{time}</b>
    </time>
  );
}

function FullscreenButton() {
  const [active, setActive] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!document.fullscreenEnabled) return null;

  const label = active ? "退出全屏" : "进入全屏";
  return (
    <button
      type="button"
      className="profile-fullscreen"
      title={label}
      aria-label={label}
      onClick={() =>
        active ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      }
    >
      <FullscreenIcon active={active} />
    </button>
  );
}

export default function SiteHeader() {
  const { island, toggleTheme } = useSiteTheme();
  const switchLabel = island ? "切换到霓虹夜景" : "切换到 Animal Island UI";
  const { pathname } = useLocation();
  const current = pathname.startsWith("/champion/") ? "/arenas" : pathname;
  return (
    <header className="profile-header">
      <Link viewTransition to="/" className="profile-logo" aria-label="西瓜的家">
        <MelonIcon />
        <span>XIGUA</span>
      </Link>
      <nav aria-label="主导航">
        <Link viewTransition to="/" aria-current={current === "/" ? "page" : undefined}>
          首页
        </Link>
        {APP_ENTRIES.map(({ to, name }) => (
          <Link viewTransition key={to} to={to} aria-current={current === to ? "page" : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      <div className="profile-info">
        <LocationWeather />
        <LocalClock />
        <button
          type="button"
          className="theme-switch"
          onClick={toggleTheme}
          aria-label={switchLabel}
          title={switchLabel}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            {island ? (
              <path d="M20.8 14A9 9 0 0 1 10 3.2a9 9 0 1 0 10.8 10.8Z" />
            ) : (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
              </>
            )}
          </svg>
          <span>{island ? "夜景" : "动森"}</span>
        </button>
        <FullscreenButton />
      </div>
    </header>
  );
}
