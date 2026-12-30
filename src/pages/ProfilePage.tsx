import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar, Button, Card, Time, Tooltip } from "animal-island-ui";
import { useReveal } from "../animations/gsap";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  LinkIcon,
  MusicIcon,
  SearchIcon,
  TrophyIcon,
  UserIcon,
} from "../components/profile/profileIcons";
import { fetchWeather, type WeatherInfo } from "../lib/weather";
import "../styles/profile.css";

const DEFAULT_TIP = "从这里逛逛本站";

// 快捷入口：常用功能一屏直达
const QUICK_LINKS = [
  { to: "/arenas", label: "海克斯大乱斗", tip: "查战绩、看排行", icon: SearchIcon },
  { to: "/music", label: "音乐坞", tip: "去音乐坞听首歌", icon: MusicIcon },
  { to: "/login", label: "账号登录", tip: "登录西瓜的家", icon: UserIcon },
];

interface AppEntry {
  to: string;
  name: string;
  desc: string;
  tags: string[];
  icon: typeof TrophyIcon;
  tone: "arena" | "music";
}

// 应用中心：同类功能收进一个入口，具体模块在入口内用 tabs 切换
const APP_ENTRIES: AppEntry[] = [
  {
    to: "/arenas",
    name: "海克斯大乱斗",
    desc: "隐藏分查询、英雄与海克斯排行、概率统计、趣味榜单和装备排行，一个入口全部看完。",
    tags: ["查分", "英雄排行", "海克斯排行", "海克斯概率", "趣味榜单", "装备排行"],
    icon: TrophyIcon,
    tone: "arena",
  },
  {
    to: "/music",
    name: "音乐坞",
    desc: "多音源搜索与在线试听，支持无损音质和沉浸式歌词舞台。",
    tags: ["多源搜索", "无损音质", "沉浸歌词"],
    icon: MusicIcon,
    tone: "music",
  },
];

interface Hitokoto {
  text: string;
  from: string;
}

// 本地句子先立即展示，远端一言回来后再替换，避免卡片长时间空白
const LOCAL_QUOTES: Hitokoto[] = [
  { text: "愿你今天的大乱斗，把把都是天胡开局。", from: "西瓜的家" },
  { text: "输赢看淡，下一把照样冲。", from: "西瓜的家" },
  { text: "海克斯乱斗，快乐才是第一羁绊。", from: "西瓜的家" },
];

export default function ProfilePage() {
  const navigate = useNavigate();
  const scopeRef = useRef<HTMLDivElement>(null);
  const [hitokoto, setHitokoto] = useState<Hitokoto>(LOCAL_QUOTES[0]);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherError, setWeatherError] = useState(false);
  const [socialTip, setSocialTip] = useState(DEFAULT_TIP);

  useReveal(scopeRef, { distance: 10, stagger: 0.05, duration: 0.4 });

  // 通过站内代理请求一言，失败时保留当前句子不动
  const requestHitokoto = useCallback(async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch("/api/hitokoto", { signal: controller.signal });
      if (!res.ok) return;
      const data = (await res.json()) as Hitokoto;
      if (data.text) setHitokoto(data);
    } catch {
      // 请求失败时保留本地或上一条句子，不阻塞页面
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    void requestHitokoto();
  }, [requestHitokoto]);

  // 天气：优先浏览器定位，成功结果缓存 12 小时
  useEffect(() => {
    let alive = true;
    fetchWeather()
      .then((info) => {
        if (alive) setWeather(info);
      })
      .catch(() => {
        if (alive) setWeatherError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // 点击换句：先立刻切到下一条本地句子，再异步拉一条远端一言
  const refreshHitokoto = useCallback(() => {
    setHitokoto((current) => {
      const index = LOCAL_QUOTES.findIndex((item) => item.text === current.text);
      return LOCAL_QUOTES[(index + 1) % LOCAL_QUOTES.length];
    });
    void requestHitokoto();
  }, [requestHitokoto]);

  const handleHitokotoKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      refreshHitokoto();
    },
    [refreshHitokoto],
  );

  const weatherText = weather
    ? `${weather.city} ${weather.text} ${weather.temperature}℃ ${weather.windDirection}风 ${weather.windPower} 级`
    : weatherError
      ? "天气暂时获取失败"
      : "正在获取天气…";

  return (
    <div className="profile-page" ref={scopeRef}>
      {/* 顶部向上引导，点击进入海克斯大乱斗 */}
      <Link to="/arenas" className="profile-scrolltop" aria-label="进入海克斯大乱斗" title="开始查分">
        <ArrowUpIcon />
      </Link>

      <section className="profile-stage">
        <div className="profile-left">
          <div className="profile-brand" data-reveal>
            <Avatar size={108} shape="circle" className="profile-logo">
              瓜
            </Avatar>
            <div className="profile-name">
              <strong>西瓜的家</strong>
              <span>ARAM MAYHEM</span>
            </div>
          </div>

          <Card className="profile-quote" data-reveal>
            <span className="profile-quote-mark" aria-hidden="true">
              “
            </span>
            <div className="profile-quote-text">
              <p className="profile-hello">Hello World !</p>
              <p>欢迎来到西瓜的家，海克斯大乱斗战绩、排行和好听的歌都在这里。</p>
            </div>
            <span className="profile-quote-mark is-close" aria-hidden="true">
              ”
            </span>
          </Card>

          <div className="profile-social" onMouseLeave={() => setSocialTip(DEFAULT_TIP)} data-reveal>
            <div className="profile-social-links">
              {QUICK_LINKS.map((item) => {
                const IconComponent = item.icon;
                return (
                  <Tooltip key={item.to} title={item.tip} placement="top">
                    <Button
                      type="text"
                      size="middle"
                      className="profile-social-btn"
                      aria-label={item.label}
                      icon={<IconComponent />}
                      onClick={() => navigate(item.to)}
                      onMouseEnter={() => setSocialTip(item.tip)}
                    />
                  </Tooltip>
                );
              })}
            </div>
            <span className="profile-social-tip">{socialTip}</span>
          </div>
        </div>

        <div className="profile-right">
          <div className="profile-func">
            <Card
              hoverable
              className="profile-card profile-hitokoto"
              onClick={refreshHitokoto}
              role="button"
              tabIndex={0}
              title="点击换一句"
              onKeyDown={handleHitokotoKeyDown}
              data-reveal
            >
              <p className="profile-hitokoto-text">{hitokoto.text}</p>
              {hitokoto.from ? (
                <span className="profile-hitokoto-from">-「 {hitokoto.from} 」</span>
              ) : null}
            </Card>

            <Card className="profile-card profile-clock" data-reveal>
              <Time
                className="profile-time"
                locale="zh-cn"
                dateFormat="YYYY 年 M 月 D 日"
                weekdayFormat="dddd"
              />
              <div className="profile-weather" title={weatherText}>
                {weatherText}
              </div>
            </Card>
          </div>
        </div>
      </section>

      <section className="profile-entries" data-reveal>
        <div className="profile-links-head">
          <LinkIcon />
          <span>应用中心</span>
        </div>

        <div className="profile-entry-grid">
          {APP_ENTRIES.map((entry) => {
            const IconComponent = entry.icon;
            return (
              <Link key={entry.to} to={entry.to} className="profile-entry-link">
                <Card hoverable className={`profile-entry is-${entry.tone}`}>
                  <span className="profile-entry-icon">
                    <IconComponent />
                  </span>
                  <div className="profile-entry-body">
                    <strong>{entry.name}</strong>
                    <p>{entry.desc}</p>
                    <div className="profile-entry-tags">
                      {entry.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  </div>
                  <span className="profile-entry-go" aria-hidden="true">
                    <ArrowRightIcon />
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
