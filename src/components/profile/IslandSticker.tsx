/** 首页、卡片和搜索横幅使用同一套平面贴纸。 */
const cream = "#fff9df";
const ink = "#554531";

const stickers = {
  melon: (
    <>
      <path d="M9 59 42 16q8-10 16 0l33 43q4 6-1 11Q50 105 10 70q-5-5-1-11Z" fill="#309573" />
      <path d="M9 59 42 16q8-10 16 0l33 43Q50 94 9 59Z" fill="#ff786d" stroke="none" />
      <path d="M10 59Q50 92 90 59" fill="none" stroke="#f8efa2" strokeWidth="5" />
      <g stroke={ink} strokeWidth="4">
        <path d="M36 43v4m28-4v4m-16-21v3" />
        <path d="M45 51q5 8 10 0" fill="none" strokeWidth="3" />
      </g>
      <path d="M27 51h6m34 0h6" stroke="#ffb7a5" strokeWidth="4" />
    </>
  ),
  star: (
    <path
      d="M46 12q4-9 8 0l10 22 24 3q9 1 2 8L72 62l5 23q2 8-6 4L50 77 29 89q-8 4-6-4l5-23L10 45q-7-7 2-8l24-3Z"
      fill="#ffd16a"
    />
  ),
  heart: (
    <path
      d="M50 88C29 71 9 56 9 35 9 9 38 7 50 28 62 7 91 9 91 35 91 56 71 71 50 88Z"
      fill="#f78b86"
    />
  ),
  fish: (
    <>
      <path d="M65 50 91 26v48Z" fill="#ffa665" />
      <path d="M7 50Q34-2 73 50 34 102 7 50Z" fill="#3bb8b1" />
      <circle cx="30" cy="46" r="6" fill={ink} strokeWidth="4" />
      <path d="M50 43q-8 7 0 14" fill="none" strokeWidth="4" />
    </>
  ),
  arena: (
    <>
      <path
        d="M14 35Q17 15 37 25q13 4 26 0Q83 15 86 35l7 32q2 25-22 6L60 62H40L29 73Q5 92 7 67Z"
        fill="#54c7b8"
      />
      <path d="M20 45h20M30 35v20" strokeWidth="7" />
      <circle cx="64" cy="48" r="5" fill="#fdf49b" stroke="none" />
      <circle cx="76" cy="38" r="5" fill="#ff8d86" stroke="none" />
      <path d="M46 54h8" strokeWidth="3" />
    </>
  ),
  music: (
    <>
      <rect x="10" y="12" width="80" height="76" rx="15" fill="#fc9e84" />
      <circle cx="46" cy="50" r="29" fill="#66597d" stroke="none" />
      <circle cx="46" cy="50" r="12" fill="#ffd671" strokeWidth="3" />
      <path
        d="M24 51a22 22 0 0 1 19-22m22 25a19 19 0 0 1-17 15"
        fill="none"
        stroke="#a59bc6"
        strokeWidth="3"
      />
      <path d="M81 31v23L70 67" fill="none" strokeWidth="5" />
      <circle cx="81" cy="29" r="6" fill="#fff2ad" strokeWidth="2" />
    </>
  ),
  search: (
    <>
      <path d="M55 55 84 84" strokeWidth="21" />
      <path d="M55 55 84 84" stroke="#f5a55e" strokeWidth="11" />
      <circle cx="40" cy="40" r="31" fill="#56bbaa" />
      <circle cx="40" cy="40" r="20" fill="#b3eff6" strokeWidth="3" />
      <path d="M28 39q0-10 11-11" fill="none" strokeWidth="4" />
    </>
  ),
  champions: (
    <>
      <path d="M28 26H9q1 28 30 28m33-28h19q-1 28-30 28" strokeWidth="12" fill="none" />
      <path
        d="M28 26H9q1 28 30 28m33-28h19q-1 28-30 28"
        stroke="#ffb647"
        strokeWidth="6"
        fill="none"
      />
      <path d="M22 15h56Q77 54 56 59v15l15 5v7H29v-7l15-5V59Q23 54 22 15" fill="#ffcc52" />
      <path d="m50 25 4 8 10 1-7 7 2 9-9-5-9 5 2-9-7-7 10-1Z" stroke="none" fill={cream} />
    </>
  ),
  augments: (
    <>
      <path d="m27 15 46 0 18 25-41 48L9 40Z" fill="#a586db" />
      <path
        d="M10 40h80M28 16l9 24 13 46 13-46 9-24M37 40l13-24 13 24"
        fill="none"
        strokeWidth="4"
      />
    </>
  ),
  rarity: (
    <>
      <rect x="15" y="15" width="70" height="70" rx="16" fill="#ef9670" />
      <path d="M33 33h.1M33 67h.1M50 50h.1M67 33h.1M67 67h.1" strokeWidth="11" />
    </>
  ),
  fun: (
    <>
      <path
        d="M50 33c-4-42 44-26 23 3 37-21 32 32 3 21 29 26-17 46-25 12-10 35-53 14-27-12-31 12-32-42 3-21C8 6 54-8 50 33Z"
        fill="#f78b86"
      />
      <circle cx="50" cy="50" r="17" fill="#ffdf77" strokeWidth="4" />
    </>
  ),
  items: (
    <>
      <path d="M12 43q0-24 18-24h40q18 0 18 24v35q0 6-6 6H18q-6 0-6-6Z" fill="#d88350" />
      <path d="M12 49h76M31 20v61m38-61v61" stroke="#ffce60" strokeWidth="7" />
      <rect x="40" y="41" width="20" height="18" rx="3" strokeWidth="3" fill="#ffc03b" />
    </>
  ),
};

export type StickerName = keyof typeof stickers;
export function IslandSticker({ name }: { name: StickerName }) {
  return (
    <svg
      className={`island-sticker sticker-${name}`}
      viewBox="0 0 100 100"
      aria-hidden="true"
      stroke={cream}
      strokeWidth="7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {stickers[name]}
    </svg>
  );
}

export function StickerField() {
  return (
    <div className="sticker-field" aria-hidden="true">
      {(["melon", "star", "heart", "fish", "fun"] as const).map((name) => (
        <IslandSticker key={name} name={name} />
      ))}
    </div>
  );
}
