import gsap from "gsap";
import { useGSAP } from "@gsap/react";

let registered = false;

/** 全局注册一次 GSAP 插件 */
export function registerGsap(): void {
  if (registered) return;
  gsap.registerPlugin(useGSAP);
  registered = true;
}

const MOTION = "(prefers-reduced-motion: no-preference)";

interface RevealOptions {
  /** 需要入场的元素选择器 */
  selector?: string;
  /** 触发重播的依赖，通常传列表数据 */
  deps?: unknown[];
  distance?: number;
  stagger?: number;
  duration?: number;
}

/**
 * 元素入场动画：只动 transform / opacity。
 * 遵守 prefers-reduced-motion，减弱分支不产生任何动画。
 */
export function useReveal(scope: React.RefObject<HTMLElement | null>, options: RevealOptions = {}) {
  const {
    selector = "[data-reveal]",
    deps = [],
    distance = 14,
    stagger = 0.06,
    duration = 0.45,
  } = options;

  useGSAP(
    () => {
      if (document.documentElement.dataset.motion === "false") return;
      // 已播放过入场的元素不再重复，避免数据到达后标题等静态内容二次闪烁
      const targets = gsap.utils
        .toArray<HTMLElement>(selector, scope.current)
        .filter((element) => element.dataset.revealDone !== "1");
      if (!targets.length) return;
      targets.forEach((element) => {
        element.dataset.revealDone = "1";
      });

      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        gsap.from(targets, {
          y: distance,
          opacity: 0,
          duration,
          ease: "power2.out",
          stagger,
          clearProps: "transform,opacity",
        });
      });
      return () => mm.revert();
    },
    { scope, dependencies: deps },
  );
}

/** 单个容器出现动画，用于 Tab 面板切换 */
export function useAppear(
  ref: React.RefObject<HTMLElement | null>,
  deps: unknown[],
  distance = 8,
): void {
  useGSAP(
    () => {
      if (document.documentElement.dataset.motion === "false") return;
      if (!ref.current) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        gsap.fromTo(
          ref.current,
          { opacity: 0, y: distance },
          { opacity: 1, y: 0, duration: 0.22, ease: "power1.out", clearProps: "transform,opacity" },
        );
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: deps },
  );
}
