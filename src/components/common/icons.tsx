import { useStaticData } from "../../data/staticData";

interface IconProps {
  id: number;
  size?: number;
  className?: string;
}

/** 尺寸与圆角统一走行内样式，避免为每个尺寸写一套 class */
const box = (size: number, radius: number) => ({
  width: size,
  height: size,
  borderRadius: radius,
});

/** 英雄头像（ARAMKit 资源） */
export function ChampionIcon({ id, size = 32, className = "" }: IconProps) {
  const { aramChampions } = useStaticData();
  const entry = aramChampions[String(id)];
  if (!entry) return <span className={`icon-fallback ${className}`} style={box(size, 8)}>?</span>;
  const [name, icon] = entry;
  return (
    <img
      className={`champ-icon ${className}`}
      style={box(size, 8)}
      src={icon}
      alt={name}
      loading="lazy"
    />
  );
}

/** 装备图标，悬停展示属性说明 */
export function ItemIcon({ id, size = 28, className = "" }: IconProps) {
  const { aramItems } = useStaticData();
  const entry = aramItems[String(id)];
  // 元数据缺失时保留占位，避免网格列塌陷
  if (!entry) {
    return (
      <span className={`icon-fallback ${className}`} style={box(size, 7)}>
        ?
      </span>
    );
  }
  const [name, icon] = entry;
  return (
    <img
      className={`item-icon ${className}`}
      style={box(size, 7)}
      src={icon}
      alt={name}
      loading="lazy"
      data-tip-type="item"
      data-tip-id={id}
    />
  );
}

/** 海克斯图标，底色按稀有度区分 */
export function AugmentIcon({ id, size = 28, className = "" }: IconProps) {
  const { aramAugments } = useStaticData();
  const entry = aramAugments[String(id)];
  // 元数据缺失时保留占位，避免排行网格把名称挤进图标列
  if (!entry) {
    return (
      <span className={`augment-tile is-fallback ${className}`} style={box(size, 7)}>
        ?
      </span>
    );
  }
  const [name, icon, rarity] = entry;
  return (
    <span
      className={`augment-tile ${className}`}
      data-rarity={rarity}
      data-tip-type="augment"
      data-tip-id={id}
      style={box(size, 7)}
    >
      <img src={icon} alt={name} loading="lazy" />
    </span>
  );
}

/** 召唤师技能图标 */
export function SpellIcon({ id, size = 26, className = "" }: IconProps) {
  const { aramSpells } = useStaticData();
  const entry = aramSpells[String(id)];
  if (!entry) return null;
  const [name, icon] = entry;
  return (
    <img
      className={`spell-icon ${className}`}
      style={box(size, 6)}
      src={icon}
      alt={name}
      loading="lazy"
      data-tip-type="spell"
      data-tip-id={id}
    />
  );
}

/** 装备缩略图：图标 + 名称，用于左栏核心出装 */
export function ItemThumb({ id, size = 40 }: IconProps) {
  const { aramItems } = useStaticData();
  const name = aramItems[String(id)]?.[0];
  return (
    <span className="item-thumb">
      <ItemIcon id={id} size={size} />
      {name ? <i>{name}</i> : null}
    </span>
  );
}

/** 召唤师技能缩略图：图标 + 名称 */
export function SpellThumb({ id, size = 30 }: IconProps) {
  const { aramSpells } = useStaticData();
  const name = aramSpells[String(id)]?.[0];
  return (
    <span className="spell-thumb">
      <SpellIcon id={id} size={size} />
      {name ? <i>{name}</i> : null}
    </span>
  );
}

interface SkillIconProps {
  championId: number;
  letter: string;
  size?: number;
}

/** 技能图标，右下角标注 Q / W / E */
export function SkillIcon({ championId, letter, size = 26 }: SkillIconProps) {
  const { aramSkills } = useStaticData();
  const entry = aramSkills[String(championId)]?.[letter];
  if (!entry) {
    return (
      <span className="skill-icon is-fallback" style={box(size, 6)}>
        {letter}
      </span>
    );
  }
  const [name, icon] = entry;
  return (
    <span
      className="skill-icon"
      style={box(size, 6)}
      data-tip-type="skill"
      data-tip-champ={championId}
      data-tip-letter={letter}
    >
      <img src={icon} alt={name} loading="lazy" />
      <em>{letter}</em>
    </span>
  );
}
