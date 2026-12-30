import { Background, Button, Input, Title } from "animal-island-ui";
import { useSiteTheme } from "../SiteTheme";
import { IslandSticker } from "../profile/IslandSticker";
import type { ReactNode } from "react";
import { SoundWaveIcon, SwordsIcon } from "../profile/profileIcons";

interface SearchBannerProps {
  music?: boolean;
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  loading: boolean;
  hint: string;
  children: ReactNode;
}

export default function SearchBanner({
  music,
  value,
  onChange,
  onSubmit,
  loading,
  hint,
  children,
}: SearchBannerProps) {
  const { island } = useSiteTheme();
  const name = music ? "音乐坞" : "海克斯大乱斗";
  const action = music ? "搜索" : "查询";
  return (
    <section className="search-banner">
      {island && (
        <Background
          className="island-banner"
          type={music ? "dots-pink" : "dots-teal"}
          aria-hidden="true"
        >
          <IslandSticker name={music ? "music" : "arena"} />
          <IslandSticker name="star" />
          <IslandSticker name={music ? "heart" : "augments"} />
        </Background>
      )}
      <div className="banner-copy">
        <p className="banner-label">
          {music ? <SoundWaveIcon /> : <SwordsIcon />}
          {music ? "MUSIC DOCK" : "ARAM MAYHEM"}
        </p>
        <h1>
          {island ? (
            <Title size="large" variant="layer" color={music ? "app-red" : "app-teal"}>
              {name}
            </Title>
          ) : (
            name
          )}
        </h1>
        <form
          role="search"
          className="banner-search"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {island ? (
            <>
              <Input
                type="search"
                size="large"
                value={value}
                allowClear
                clearAriaLabel="清空搜索"
                onClear={() => onChange("")}
                onChange={(event) => onChange(event.target.value)}
                placeholder={music ? "搜索歌曲、歌手或专辑" : "输入昵称#编号，查询战绩与隐藏分"}
                aria-label={music ? "搜索歌曲" : "昵称与编号"}
                autoComplete="off"
                spellCheck={false}
              />
              <Button type="primary" size="large" htmlType="submit" loading={loading}>
                {action}
              </Button>
            </>
          ) : (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6" />
              </svg>
              <input
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={music ? "搜索歌曲、歌手或专辑" : "输入昵称#编号，查询战绩与隐藏分"}
                aria-label={music ? "搜索歌曲" : "昵称与编号"}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" disabled={loading}>
                {loading ? action + "中…" : action}
              </button>
            </>
          )}
        </form>
        {hint && (
          <p className="search-hint" role="alert">
            {hint}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
