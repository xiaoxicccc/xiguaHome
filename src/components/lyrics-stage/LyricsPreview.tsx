import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { buildStageLines } from "../../lib/lyricsStage";
import type { MusicTrack } from "../../api/types";
import LyricsStage from "./LyricsStage";

// 仅用本地文字与时间轴预览可视化，不创建音频元素或更改用户的歌单。
const verses = [
  "在一颗西瓜里过夏天",
  "风把午后吹成一片海",
  "白云在屋檐边打盹",
  "一枚汽水瓶盖落进黄昏",
  "街灯悄悄亮了起来",
  "有颗星星停在指尖",
  "月光刚刚好",
  "足够照亮回家的路",
  "把口袋里的晚风分你一半",
  "让这座小城慢一点",
  "沿着河岸走到尽头",
  "我们等第一班日出",
  "橘色的光越过山头",
  "远处的船轻轻靠岸",
  "潮声在耳边铺开",
  "新的一天从这里出发",
  "摘一片叶子当船帆",
  "带上还没讲完的故事",
  "下一个路口见",
  "又是一个透明的夏天",
];
const duration = verses.length * 3.2;
const lines = buildStageLines(
  { plain: [], synced: verses.map((text, i) => ({ text, time: i * 3.2 })) },
  duration,
);
const track: MusicTrack = {
  uid: "xigua-visual-preview",
  title: "西瓜的夏天",
  artists: ["静音预览"],
  cover: "",
  album: "",
  duration,
  qualities: [],
  source: "local",
  sourceId: "preview",
};

export default function LyricsPreview({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const anchor = useRef({ time: 0, start: performance.now() });
  const [running, setRunning] = useState(true);
  const getTime = useCallback(() => {
    const { time, start } = anchor.current;
    return (time + (running ? (performance.now() - start) / 1000 : 0)) % duration;
  }, [running]);
  function seek(time: number) {
    anchor.current = { time: Math.min(duration - 0.01, time), start: performance.now() };
  }
  return (
    <LyricsStage
      preview
      onClose={onClose ?? (() => navigate("/music", { replace: true }))}
      track={track}
      lines={lines}
      duration={duration}
      getTime={getTime}
      playing={running}
      onTogglePlay={() => {
        seek(getTime());
        setRunning(!running);
      }}
      onSeek={seek}
      volume={0}
      onVolumeChange={() => {}}
      onToggleMute={() => {}}
    />
  );
}
