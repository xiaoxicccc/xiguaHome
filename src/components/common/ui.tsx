import type { ReactNode } from "react";
import { LOW_SAMPLE } from "../../lib/constants";
import { formatNumber, signedPct } from "../../lib/format";

/** 筛选胶囊按钮，保持键盘可访问性 */
export function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`filter-chip${active ? " is-active" : ""}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** 梯队徽章 */
export function TierBadge({ tier }: { tier?: string }) {
  return (
    <span className="tier-badge" data-tier={tier || undefined}>
      {tier || "—"}
    </span>
  );
}

/** 收益率文本：比率差值带正负色 */
export function GainText({ gain }: { gain: number }) {
  const className = Number.isFinite(gain) ? (gain >= 0 ? "is-up" : "is-down") : "";
  return <span className={className}>{signedPct(gain)}</span>;
}

/** 样本量说明，低于阈值时附带可悬浮的警告点 */
export function SampleNote({ sample }: { sample?: number }) {
  if (sample === undefined || !Number.isFinite(sample)) return null;
  const low = sample < LOW_SAMPLE;
  return (
    <span className="sample-note">
      样本 {formatNumber(sample)} 场
      {low ? (
        <span className="warn-dot" data-tip-sample={sample}>
          !
        </span>
      ) : null}
    </span>
  );
}

/** 数据来源说明 */
export function SourceNote({ children }: { children: ReactNode }) {
  return <p className="source-note">{children}</p>;
}
