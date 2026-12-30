import { useState } from "react";
import { NoteIcon } from "./icons";

interface MusicCoverProps {
  src: string;
  alt: string;
  className?: string;
}

/** 专辑封面，缺图或加载失败时回退到音符占位 */
export default function MusicCover({ src, alt, className = "" }: MusicCoverProps) {
  const [failedSrc, setFailedSrc] = useState("");
  const visible = Boolean(src) && failedSrc !== src;

  return (
    <span className={`music-cover${className ? ` ${className}` : ""}`}>
      {visible ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailedSrc(src)} />
      ) : (
        <NoteIcon />
      )}
    </span>
  );
}
