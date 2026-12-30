import { SkillIcon } from "../common/icons";

/** 技能加点顺序：E › Q › W */
export default function SkillOrder({
  championId,
  order,
}: {
  championId: number;
  order: string;
}) {
  const letters = order
    .split(">")
    .map((letter) => letter.trim())
    .filter(Boolean);

  return (
    <div className="cp-skill-order">
      {letters.map((letter, index) => (
        <span key={`${letter}-${index}`} className="cp-skill-step">
          {index > 0 ? <span className="cp-arrow">›</span> : null}
          <SkillIcon championId={championId} letter={letter} size={30} />
        </span>
      ))}
    </div>
  );
}
