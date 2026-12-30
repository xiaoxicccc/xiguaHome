import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { StageInput } from "../../../vendor/folia/contract";

interface FrameProps extends StageInput {
  onDismissPanels: () => void;
  onEscape: () => void;
}

/** Keep a single document alive through style changes. Folia owns all layers and transitions. */
export default function FoliaFrame(props: FrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(0);
  const { mode, track, lines, duration, playing, preview, audio } = props;
  const actions = useRef(props);
  useLayoutEffect(() => {
    actions.current = props;
  });
  const [callbacks] = useState(() => ({
    getTime: () => actions.current.getTime(),
    onSeek: (time: number) => actions.current.onSeek(time),
  }));

  useLayoutEffect(() => {
    if (loaded <= 0) return;
    const engine = frame.current?.contentWindow?.xiguaFolia;
    if (!engine) {
      setLoaded(-1);
      return;
    }
    let cover = "";
    if (track.cover) {
      try {
        const url = new URL(track.cover, document.baseURI);
        if (["https:", "http:", "blob:", "data:"].includes(url.protocol)) cover = url.href;
      } catch {
        /* 无效封面沿用无封面模式 */
      }
    }
    engine.render({
      mode,
      track: { ...track, cover },
      lines,
      duration,
      playing,
      preview,
      audio,
      ...callbacks,
    });
  }, [loaded, mode, track, lines, duration, playing, preview, audio, callbacks]);

  useEffect(() => {
    const target = frame.current?.contentWindow;
    if (!target || loaded <= 0) return;
    const dismiss = () => actions.current.onDismissPanels();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") actions.current.onEscape();
    };
    target.addEventListener("pointerdown", dismiss);
    target.addEventListener("keydown", escape);
    return () => {
      target.removeEventListener("pointerdown", dismiss);
      target.removeEventListener("keydown", escape);
    };
  }, [loaded]);

  if (loaded < 0) return <p role="alert">未能加载 Folia，请重新打开歌词舞台</p>;
  return (
    <>
      <iframe
        className="stage-frame"
        ref={frame}
        src={`${import.meta.env.BASE_URL}folia-stage/index.html`}
        title="Folia 沉浸歌词"
        onLoad={() => setLoaded((n) => n + 1)}
        onError={() => setLoaded(-1)}
      />
      {!loaded && (
        <span className="stage-loading" role="status">
          正在加载 Folia…
        </span>
      )}
    </>
  );
}
