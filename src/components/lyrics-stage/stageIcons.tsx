import type { ReactNode } from "react";
import type { StageThemeKey } from "../../lib/lyricsStage";

interface IconProps {
  className?: string;
}

/** 统一的线性图标外壳 */
function Icon({ children, className }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function BackIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14.5 5.5 8 12l6.5 6.5" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6.5 6.5 11 11m0-11-11 11" />
    </Icon>
  );
}

export function StyleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="4" width="6" height="6" rx="1.5" />
      <rect x="14" y="4" width="6" height="6" rx="1.5" />
      <rect x="4" y="14" width="6" height="6" rx="1.5" />
      <rect x="14" y="14" width="6" height="6" rx="1.5" />
    </Icon>
  );
}

/* ---------- 各可视化风格图标 ---------- */

function TuneGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 8h6m3 0h6M4.5 16h2.5m3 0h9.5" />
      <circle cx="12" cy="8" r="1.6" />
      <circle cx="8.5" cy="16" r="1.6" />
    </Icon>
  );
}

function SonnetGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 8V4.5H8m8 0h3.5V8m0 8v3.5H16m-8 0H4.5V16" />
      <path d="M8.5 10h7m-7 4h4.5" />
    </Icon>
  );
}

function TemperaGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M4 9.5h16" />
      <path d="M8 14.5h8" />
    </Icon>
  );
}

function LumiereGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4.5 5 19h14L12 4.5Z" />
      <path d="M12 9.5v5m-2.5-2.5h5" />
    </Icon>
  );
}

function HanabiGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v5m0 7v5M3.5 12h5m7 0h5M6 6l3.5 3.5m5 5L18 18M18 6l-3.5 3.5m-5 5L6 18" />
      <circle cx="12" cy="12" r="1.4" />
    </Icon>
  );
}

function MachiGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 19.5V11l5-3 5 3v8.5M14 19.5v-6h5.5v6M3 19.5h18" />
      <path d="M7 12.5h1m2.5 0h1M7 15.5h1m2.5 0h1m6-.5h1.5" />
    </Icon>
  );
}

function NebbiaGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="6" width="16" height="12" rx="2.5" />
      <path d="M7 10.5h6m-4 3.5h8" />
    </Icon>
  );
}

function ClassicGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m12 4 1.9 4.7L19 10l-5.1 1.3L12 16l-1.9-4.7L5 10l5.1-1.3L12 4Z" />
    </Icon>
  );
}

function TiltGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 6h7M9 12h7M6 18h7" />
    </Icon>
  );
}

function StillGlyph(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 8h14M7 12h10M9 16h6" />
    </Icon>
  );
}

const THEME_GLYPHS: Record<StageThemeKey, (props: IconProps) => ReactNode> = {
  partita: () => (
    <Icon>
      <path d="M3 18h5v-5h5V8h7" />
    </Icon>
  ),
  cadenza: ClassicGlyph,
  fume: TiltGlyph,
  claddagh: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
    </Icon>
  ),
  monet: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="15" cy="12" r="4" />
      <path d="M6 9h3m-3 4h2" />
    </Icon>
  ),
  pendolo: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </Icon>
  ),
  cappella: () => (
    <Icon>
      <path d="M3 4h18v13H9l-6 4Z M8 9h8m-8 4h4" />
    </Icon>
  ),
  diorama: () => (
    <Icon>
      <path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10v10m-9-15 9 5 9-5" />
    </Icon>
  ),
  miro: NebbiaGlyph,
  metaphor: TemperaGlyph,
  tune: TuneGlyph,
  sonnet: SonnetGlyph,
  tempera: TemperaGlyph,
  lumiere: LumiereGlyph,
  hanabi: HanabiGlyph,
  machi: MachiGlyph,
  nebbia: NebbiaGlyph,
  classic: ClassicGlyph,
  tilt: TiltGlyph,
  still: StillGlyph,
};

/** 根据主题 key 渲染对应线性图标 */
export function StageThemeIcon({ theme, className }: IconProps & { theme: StageThemeKey }) {
  const Glyph = THEME_GLYPHS[theme];
  return <Glyph className={className} />;
}
