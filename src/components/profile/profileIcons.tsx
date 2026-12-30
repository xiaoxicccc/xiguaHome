import type { ReactNode, SVGProps } from "react";

function Icon({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function MelonIcon() {
  return (
    <svg viewBox="0 0 44 42" fill="none" aria-hidden="true">
      <g transform="rotate(14 22 21)">
        <path d="M20 4q2-3 4 0l16 23Q22 41 4 27Z" fill="#ff5578" />
        <path d="M4 27q18 14 36 0" stroke="#fff4ee" strokeWidth="2.5" />
        <path d="M2.5 30q19.5 15 39 0" stroke="#52ffcd" strokeWidth="4.4" strokeLinecap="round" />
        <g fill="#1c1231">
          <ellipse cx="22" cy="14.5" rx="1.45" ry="2.6" />
          <ellipse cx="15" cy="23.5" rx="1.55" ry="2.65" transform="rotate(23 15 23.5)" />
          <ellipse cx="28.5" cy="23.5" rx="1.55" ry="2.65" transform="rotate(-23 28.5 23.5)" />
        </g>
      </g>
    </svg>
  );
}

export function ArrowLeftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </Icon>
  );
}

export function ArrowRightIcon() {
  return (
    <Icon>
      <path d="M3 12h17m-6-6 6 6-6 6" />
    </Icon>
  );
}

export function RefreshIcon() {
  return (
    <Icon>
      <path d="M20 5v5h-5m-11 9v-5h5" />
      <path d="M20 10a8.2 8.2 0 0 0-15-2M4 14a8.2 8.2 0 0 0 15 2" />
    </Icon>
  );
}

export function SwordsIcon() {
  return (
    <Icon>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6m-3 3 5 5" />
      <path d="m14.5 7.5 4.5-4.5h3v3l-4.5 4.5M5 13l6 6m-3-3-5 5m3.5-6.5 2-2m1 5 2-2" />
    </Icon>
  );
}

export function SoundWaveIcon() {
  return (
    <Icon strokeWidth="2.4">
      <path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4" />
    </Icon>
  );
}

export function WeatherIcon({ text }: { text?: string }) {
  if (text === "晴") {
    return (
      <Icon>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1" />
      </Icon>
    );
  }
  const rain = text?.includes("雨");
  return (
    <Icon>
      {!rain && <path d="M4 11a4.5 4.5 0 0 1 7-5M7 1v1M2 3l1 1M1 8h1" />}
      <path d="M7 17a4 4 0 0 1 0-8 5.7 5.7 0 0 1 11 1 3.5 3.5 0 0 1 0 7Z" />
      {rain && <path d="m8 20-1 2m6-2-1 2m6-2-1 2" />}
    </Icon>
  );
}

export function FullscreenIcon({ active }: { active: boolean }) {
  return (
    <Icon>
      <path
        d={active ? "M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5" : "M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"}
      />
    </Icon>
  );
}

export function FireworkIcon() {
  return (
    <Icon>
      <path d="M12 13v9M9 15l-2 4m8-4 2 4M12 3v4M5 5l3 3m11-3-3 3M2 12l4-1m16 1-4-1" />
      <path d="M3 17h.01M21 17h.01M8 2h.01M16 2h.01" strokeWidth="2.3" />
    </Icon>
  );
}
