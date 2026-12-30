import { useRef } from "react";
import { Button, Card, Input, Tag, Title } from "animal-island-ui";
import { useReveal } from "../../animations/gsap";

interface SearchHeroProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  hint: string;
  recent: string[];
  onJumpRecent: (item: string) => void;
  onRemoveRecent: (item: string) => void;
  onClearRecent: () => void;
}

/** 拆分「昵称#编号」，仅用于展示 */
function splitRiotId(item: string): { name: string; tag: string } {
  const index = item.lastIndexOf("#");
  return index > 0
    ? { name: item.slice(0, index), tag: item.slice(index + 1) }
    : { name: item, tag: "" };
}

export default function SearchHero({
  value,
  onChange,
  onSubmit,
  loading,
  hint,
  recent,
  onJumpRecent,
  onRemoveRecent,
  onClearRecent,
}: SearchHeroProps) {
  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef);

  return (
    <section className="hero" ref={scopeRef}>
      <div className="hero-head" data-reveal>
        <p className="hero-eyebrow">
          <span className="dot" aria-hidden="true" />
          ARAM MAYHEM · 隐藏分查询
        </p>
        <h1 className="hero-title">
          <Title size="large" color="app-teal">
            看看你的海斗在别人眼里什么水平？
          </Title>
        </h1>
        <p className="hero-sub">输入「昵称#编号」，查询隐藏分、综合评价与最近对局</p>
      </div>

      <Card className="search-panel" data-reveal>
        <form
          className="search-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <Input
            className="search-input"
            size="large"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onClear={() => onChange("")}
            allowClear
            placeholder="昵称#编号，例如 南京小野猫#17566"
            aria-label="昵称与编号"
            autoComplete="off"
            spellCheck={false}
          />
          <Button type="primary" size="large" htmlType="submit" loading={loading}>
            查询
          </Button>
        </form>

        {hint ? (
          <p className="search-hint" role="alert">
            {hint}
          </p>
        ) : null}

        {recent.length ? (
          <div className="recent-bar">
            <span className="recent-label">最近查询</span>
            <div className="recent-chips">
              {recent.map((item) => {
                const { name, tag } = splitRiotId(item);
                return (
                  <Tag
                    key={item}
                    color="app-teal"
                    variant="soft"
                    closable
                    onClick={() => onJumpRecent(item)}
                    onClose={() => onRemoveRecent(item)}
                  >
                    <span className="recent-name">
                      {name}
                      <em>#{tag}</em>
                    </span>
                  </Tag>
                );
              })}
            </div>
            <Button type="text" size="small" onClick={onClearRecent}>
              清空
            </Button>
          </div>
        ) : null}
      </Card>
    </section>
  );
}
