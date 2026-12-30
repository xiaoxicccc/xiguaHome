import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import "../../styles/volume-popover.css";

interface VolumePopoverProps {
  volume: number;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  /** 触发按钮的附加类名，用来适配播放器浅色按钮与舞台深色按钮 */
  buttonClassName?: string;
}

/** 线性喇叭图标：muted 时显示静音叉号 */
function SpeakerIcon({ muted }: { muted: boolean }) {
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
    >
      <path d="M4.5 9.5h3.2L12 5.8a.8.8 0 0 1 1.3.6v11.2a.8.8 0 0 1-1.3.6l-4.3-3.7H4.5a.8.8 0 0 1-.8-.8v-3.4a.8.8 0 0 1 .8-.8Z" />
      {muted ? (
        <path d="m16 9.5 4.5 5m0-5-4.5 5" />
      ) : (
        <path d="M15.6 9.2a4 4 0 0 1 0 5.6m2.4-8a7.4 7.4 0 0 1 0 10.4" />
      )}
    </svg>
  );
}

interface PanelPosition {
  left: number;
  bottom: number;
}

/**
 * 音量气泡：喇叭按钮 + 悬浮弹出的竖向音量条。
 * 面板通过 Portal 挂到 body 并使用 fixed 定位，避免被播放器卡片裁切。
 */
export default function VolumePopover({
  volume,
  onVolumeChange,
  onToggleMute,
  buttonClassName,
}: VolumePopoverProps) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const closeTimerRef = useRef<number | undefined>(undefined);

  const percent = Math.round(volume * 100);
  const muted = volume === 0;

  const updatePosition = useCallback(() => {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    setPosition({
      left: Math.min(window.innerWidth - 36, Math.max(36, rect.left + rect.width / 2)),
      bottom: window.innerHeight - rect.top + 12,
    });
  }, []);

  const show = () => {
    window.clearTimeout(closeTimerRef.current);
    setOpen(true);
  };

  const scheduleHide = () => {
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      if (!draggingRef.current) setOpen(false);
    }, 200);
  };

  // 展开期间跟随按钮位置（滚动、窗口缩放时重新定位）
  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const handleChange = () => updatePosition();
    window.addEventListener("resize", handleChange);
    window.addEventListener("scroll", handleChange, true);
    return () => {
      window.removeEventListener("resize", handleChange);
      window.removeEventListener("scroll", handleChange, true);
    };
  }, [open, updatePosition]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  // 点击外部关闭，Esc 优先收起气泡而不退出舞台
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const setVolumeByPointer = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = (rect.bottom - clientY) / rect.height;
    onVolumeChange(Math.min(1, Math.max(0, ratio)));
  };

  const handleTrackPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    draggingRef.current = true;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    setVolumeByPointer(event.clientY);
  };

  const handleTrackPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    setVolumeByPointer(event.clientY);
  };

  const handleTrackPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === "ArrowUp" || event.key === "ArrowRight") next = volume + 0.05;
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") next = volume - 0.05;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 1;
    if (next === null) return;
    event.preventDefault();
    onVolumeChange(Math.min(1, Math.max(0, Math.round(next * 100) / 100)));
  };

  return (
    <span
      ref={rootRef}
      className="volume-popover"
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
      onFocus={show}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleHide();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={`volume-popover-trigger${buttonClassName ? ` ${buttonClassName}` : ""}`}
        onClick={() => {
          onToggleMute();
          show();
        }}
        aria-label={muted ? "取消静音" : "静音"}
        aria-expanded={open}
        title={muted ? "取消静音" : `音量 ${percent}%`}
      >
        <SpeakerIcon muted={muted} />
      </button>

      {open && position
        ? createPortal(
            <div
              ref={panelRef}
              className={`volume-popover-panel${dragging ? " is-dragging" : ""}`}
              style={{ left: `${position.left}px`, bottom: `${position.bottom}px` }}
              role="group"
              aria-label="音量调节"
              onMouseEnter={show}
              onMouseLeave={scheduleHide}
            >
              <div
                ref={trackRef}
                className="volume-popover-track"
                role="slider"
                tabIndex={0}
                aria-label="音量"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={`${percent}%`}
                onPointerDown={handleTrackPointerDown}
                onPointerMove={handleTrackPointerMove}
                onPointerUp={handleTrackPointerEnd}
                onPointerCancel={handleTrackPointerEnd}
                onKeyDown={handleTrackKeyDown}
              >
                <span className="volume-popover-fill" style={{ height: `${percent}%` }} />
                <span className="volume-popover-thumb" style={{ bottom: `${percent}%` }} />
              </div>
              <span className="volume-popover-value">{percent}%</span>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
