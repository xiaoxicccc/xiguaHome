import SearchBanner from "../common/SearchBanner";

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
  return (
    <SearchBanner {...{ value, onChange, onSubmit, loading, hint }}>
      {recent.length ? (
        <div className="recent-bar">
          <span className="recent-label">最近查询</span>
          <div className="recent-chips">
            {recent.map((item) => {
              const { name, tag } = splitRiotId(item);
              return (
                <span className="recent-item" key={item}>
                  <button type="button" className="recent-name" onClick={() => onJumpRecent(item)}>
                    {name}
                    <em>#{tag}</em>
                  </button>
                  <button
                    type="button"
                    aria-label={"移除 " + item}
                    onClick={() => onRemoveRecent(item)}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
          <button type="button" onClick={onClearRecent}>
            清空
          </button>
        </div>
      ) : null}
    </SearchBanner>
  );
}
