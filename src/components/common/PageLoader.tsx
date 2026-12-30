import { useEffect, useState } from "react";
import { Loading } from "animal-island-ui";
import { preloadStaticData } from "../../data/staticData";

type Phase = "in" | "out" | "done";

/** 首屏加载：官方圆形扩散，元数据就绪后圆形展开露出页面 */
export default function PageLoader() {
  const [phase, setPhase] = useState<Phase>("in");

  useEffect(() => {
    let alive = true;
    // 至少展示一小段时间，避免加载动画一闪而过
    const minDelay = new Promise((resolve) => setTimeout(resolve, 900));
    Promise.all([preloadStaticData().catch(() => undefined), minDelay]).then(() => {
      if (alive) setPhase("out");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (phase !== "out") return;
    const timer = setTimeout(() => setPhase("done"), 650);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <Loading
      active={phase === "in"}
      type="circle"
      showBoat={false}
      tip="正在加载西瓜的家…"
      delay={0}
      fadeDuration={0.6}
    />
  );
}
