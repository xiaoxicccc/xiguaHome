import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useStaticData, type StaticData } from "../../data/staticData";
import { LOW_SAMPLE, RARITY_LABEL } from "../../lib/constants";
import { pct, signedPct } from "../../lib/format";

/** 单件装备说明：首段短行做成属性标签，其余分段展示 */
function ItemTip({ data, id }: { data: StaticData; id: string }) {
  const [name, , desc, gold] = data.items[id] ?? [];
  const text = String(desc ?? "").trim();
  const blocks = text ? text.split(/\n\s*\n/) : [];
  let statsLines: string[] = [];
  let rest = blocks;

  if (blocks.length) {
    const firstLines = blocks[0]
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const isStats = firstLines.length > 0 && firstLines.every((line) => line.length <= 24);
    if (isStats && blocks.length > 1) {
      statsLines = firstLines;
      rest = blocks.slice(1);
    } else if (isStats && firstLines.length > 1) {
      statsLines = firstLines;
      rest = [];
    }
  }

  return (
    <>
      <div className="tip-head">
        <strong>{name ?? "装备"}</strong>
        {gold !== undefined ? <span className="tip-gold">{gold} 金币</span> : null}
      </div>
      {statsLines.length ? (
        <div className="tip-stats">
          {statsLines.map((line, index) => (
            <span key={`${index}-${line}`}>{line}</span>
          ))}
        </div>
      ) : null}
      {rest.map((block, index) => (
        <p className="tip-desc" key={`${index}-${block}`}>
          {block.trim()}
        </p>
      ))}
      {!statsLines.length && !rest.length ? <p className="tip-desc">暂无属性说明</p> : null}
    </>
  );
}

/** 海克斯说明 */
function AugmentTip({ data, id }: { data: StaticData; id: string }) {
  const [name, , rarity, desc] = data.augments[id] ?? [];
  return (
    <>
      <div className="tip-head">
        <span className="tip-rank" data-rarity={rarity}>
          {RARITY_LABEL[rarity] ?? "海克斯"}
        </span>
        <strong>{name}</strong>
      </div>
      <p className="tip-desc">{desc || "暂无效果说明"}</p>
    </>
  );
}

/** 召唤师技能说明 */
function SpellTip({ data, id }: { data: StaticData; id: string }) {
  const [name, , desc] = data.aramSpells[id] ?? [];
  return (
    <>
      <div className="tip-head">
        <span className="tip-rank">召唤师技能</span>
        <strong>{name ?? "未知技能"}</strong>
      </div>
      <p className="tip-desc">{desc || "本局携带的召唤师技能。"}</p>
    </>
  );
}

/** 技能加点说明 */
function SkillTip({ data, champ, letter }: { data: StaticData; champ: string; letter: string }) {
  const [name, , desc] = data.aramSkills[champ]?.[letter] ?? [];
  const champion = data.aramChampions[champ]?.[0];
  return (
    <>
      <div className="tip-head">
        <span className="tip-rank">{letter} 技能</span>
        <strong>{name ?? "未知技能"}</strong>
      </div>
      <p className="tip-desc">
        {desc || (champion ? `${champion} 的 ${letter} 技能。` : "加点顺序按胜率统计推荐。")}
      </p>
    </>
  );
}

interface SynergyPayload {
  aug: string;
  item: string;
  slot: string;
  combined: string;
  base: string;
  delta: string;
  pick: string;
}

/** 海克斯联动出装说明 */
function SynergyTip({ data, payload }: { data: StaticData; payload: SynergyPayload }) {
  const [augName, augIcon] = data.aramAugments[payload.aug] ?? [];
  const [itemName, itemIcon] = data.aramItems[payload.item] ?? [];
  const combined = Number(payload.combined);
  const base = Number(payload.base);
  const delta = Number(payload.delta);
  const pick = Number(payload.pick);
  const deltaClass = Number.isFinite(delta) ? (delta >= 0 ? "is-up" : "is-down") : "";

  return (
    <>
      <div className="syn-head">
        <span className="syn-badge">联动</span>
        <b>海克斯联动出装</b>
      </div>
      <p className="syn-label">关联海克斯</p>
      <div className="syn-aug">
        {augIcon ? <img src={augIcon} alt={augName} /> : null}
        <span>{augName ?? "未知海克斯"}</span>
      </div>
      <div className="syn-item">
        {itemIcon ? <img src={itemIcon} alt={itemName} /> : null}
        <div>
          <b>{itemName ?? "未知装备"}</b>
          <span>第 {payload.slot || "?"} 件</span>
        </div>
      </div>
      <div className="syn-stats">
        <div>
          <span>出它</span>
          <b className="is-up">{pct(combined * 100)}</b>
        </div>
        <div>
          <span>不出它</span>
          <b>{pct(base * 100)}</b>
        </div>
        <div>
          <span>协同增益</span>
          <b className={deltaClass}>{signedPct(delta)}</b>
        </div>
        <div>
          <span>出装率</span>
          <b>{pct(pick * 100)}</b>
        </div>
      </div>
    </>
  );
}

function SampleTip({ sample }: { sample: string }) {
  const count = Number(sample);
  const low = Number.isFinite(count) && count < LOW_SAMPLE;
  return (
    <>
      <div className="tip-head">
        <strong>低样本警告</strong>
      </div>
      <p className="tip-desc">样本数：{Number.isFinite(count) ? count : "—"} 场</p>
      <p className="tip-desc">
        {low
          ? `低于 ${LOW_SAMPLE} 场，统计结果可能不稳定，请谨慎参考。`
          : "样本量充足，统计结果相对可靠。"}
      </p>
    </>
  );
}

function buildTip(target: HTMLElement, data: StaticData): { node: ReactNode; wide: boolean } | null {
  const { dataset } = target;
  if (dataset.tipSample !== undefined) {
    return { node: <SampleTip sample={dataset.tipSample} />, wide: false };
  }
  if (dataset.tipType === "synergy") {
    return {
      node: (
        <SynergyTip
          data={data}
          payload={{
            aug: dataset.synAug ?? "",
            item: dataset.synItem ?? "",
            slot: dataset.synSlot ?? "",
            combined: dataset.synCombined ?? "",
            base: dataset.synBase ?? "",
            delta: dataset.synDelta ?? "",
            pick: dataset.synPick ?? "",
          }}
        />
      ),
      wide: true,
    };
  }
  if (dataset.tipType === "spell" && dataset.tipId) {
    return { node: <SpellTip data={data} id={dataset.tipId} />, wide: false };
  }
  if (dataset.tipType === "skill" && dataset.tipChamp && dataset.tipLetter) {
    return {
      node: <SkillTip data={data} champ={dataset.tipChamp} letter={dataset.tipLetter} />,
      wide: false,
    };
  }
  if (!dataset.tipId) return null;
  if (dataset.tipType === "augment") {
    return { node: <AugmentTip data={data} id={dataset.tipId} />, wide: false };
  }
  return { node: <ItemTip data={data} id={dataset.tipId} />, wide: false };
}

/**
 * 全局唯一的悬浮说明层。
 * 页面里任意元素带 data-tip-* 即可获得说明，避免每个图标挂一个 Tooltip 实例。
 */
export default function TipLayer() {
  const data = useStaticData();
  const boxRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const pointRef = useRef({ x: 0, y: 0 });
  const [tip, setTip] = useState<{ node: ReactNode; wide: boolean } | null>(null);

  const place = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const gap = 14;
    const rect = box.getBoundingClientRect();
    const { x, y } = pointRef.current;
    let left = x + gap;
    let top = y + gap;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - gap;
    if (top + rect.height > window.innerHeight - 8) top = y - rect.height - gap;
    box.style.transform = `translate3d(${Math.max(8, left)}px, ${Math.max(8, top)}px, 0)`;
  }, []);

  const hide = useCallback(() => {
    targetRef.current = null;
    setTip(null);
  }, []);

  useEffect(() => {
    const findTarget = (node: EventTarget | null) =>
      node instanceof Element
        ? node.closest<HTMLElement>("[data-tip-type], [data-tip-sample]")
        : null;

    const onOver = (event: MouseEvent) => {
      const target = findTarget(event.target);
      if (!target || target === targetRef.current) return;
      const built = buildTip(target, data);
      if (!built) return;
      targetRef.current = target;
      pointRef.current = { x: event.clientX, y: event.clientY };
      setTip(built);
      requestAnimationFrame(place);
    };

    const onMove = (event: MouseEvent) => {
      if (!targetRef.current) return;
      pointRef.current = { x: event.clientX, y: event.clientY };
      place();
    };

    const onOut = (event: MouseEvent) => {
      const target = findTarget(event.target);
      if (target && !target.contains(event.relatedTarget as Node | null)) hide();
    };

    document.addEventListener("mouseover", onOver);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseout", onOut);
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    return () => {
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseout", onOut);
      window.removeEventListener("scroll", hide, { capture: true });
    };
  }, [data, hide, place]);

  // 内容更新后尺寸变化，需要重新校正位置
  useEffect(() => {
    if (tip) place();
  }, [tip, place]);

  return (
    <div
      ref={boxRef}
      className={`tip-layer${tip ? " is-visible" : ""}${tip?.wide ? " tip-layer--wide" : ""}`}
      role="tooltip"
      aria-hidden={!tip}
    >
      {tip?.node}
    </div>
  );
}
