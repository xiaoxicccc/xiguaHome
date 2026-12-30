export function NoteIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M9 18.5a2.5 2.5 0 1 1-2-2.45V5.2l12-2.7v12.05a2.5 2.5 0 1 1-2-2.45V7.1l-8 1.8v9.6Z" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <rect x="7" y="5" width="4" height="14" rx="1.2" />
      <rect x="13" y="5" width="4" height="14" rx="1.2" />
    </svg>
  );
}

export function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 20.5 4.7 13.7a4.7 4.7 0 0 1 0-6.7 4.8 4.8 0 0 1 6.8 0l.5.5.5-.5a4.8 4.8 0 0 1 6.8 0 4.7 4.7 0 0 1 0 6.7L12 20.5Z" />
    </svg>
  );
}

export function PlaylistAddIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 6h12M4 12h12M4 18h7" />
      <path d="M18 14v6M15 17h6" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 7h16M9 7V5h6v2M6.5 7l.8 12h9.4l.8-12M10 11v5M14 11v5" />
    </svg>
  );
}

export function PlaylistIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 6h11M4 12h11M4 18h7" />
      <path d="M18.5 17.5a2 2 0 1 1-1.5-1.94V7l4-1v8" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <rect x="5" y="5.5" width="2.4" height="13" rx="1" />
      <path d="M19 5.8a1 1 0 0 0-1.55-.83l-8.2 5.4a1 1 0 0 0 0 1.67l8.2 5.4A1 1 0 0 0 19 16.6V5.8Z" />
    </svg>
  );
}

export function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <rect x="16.6" y="5.5" width="2.4" height="13" rx="1" />
      <path d="M5 5.8a1 1 0 0 1 1.55-.83l8.2 5.4a1 1 0 0 1 0 1.67l-8.2 5.4A1 1 0 0 1 5 16.6V5.8Z" />
    </svg>
  );
}

export function ShuffleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 7h3c1.7 0 3.2.8 4.1 2.2l2.8 4.1c.9 1.4 2.4 2.2 4.1 2.2h3" />
      <path d="m17.5 4.5 3 2.5-3 2.5" />
      <path d="M3.5 17h3c1.7 0 3.2-.8 4.1-2.2l.6-.9" />
      <path d="M13.8 9.6l.6-.4c.9-1.4 2.4-2.2 4.1-2.2h2" />
      <path d="m17.5 14.5 3 2.5-3 2.5" />
    </svg>
  );
}

export function OrderLoopIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7h11" />
      <path d="m15 4.5 2.5 2.5L15 9.5" />
      <path d="M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5h-11" />
      <path d="m9 14.5-2.5 2.5L9 19.5" />
    </svg>
  );
}

export function RepeatOneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7h11" />
      <path d="m15 4.5 2.5 2.5L15 9.5" />
      <path d="M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5h-11" />
      <path d="m9 14.5-2.5 2.5L9 19.5" />
      <path d="M11.4 10.8 12.8 10v4" />
    </svg>
  );
}

export function FolderPlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 7.5a2 2 0 0 1 2-2h3.2l2 2.2h7.8a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z" />
      <path d="M12 11v5M9.5 13.5h5" />
    </svg>
  );
}
