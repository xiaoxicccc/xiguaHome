import { useState, useEffect, useLayoutEffect } from "react";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionKey = "xigua:profile:motion";

function initialMotion() {
  try {
    const saved = sessionStorage.getItem(motionKey);
    if (saved !== null) return saved === "true";
  } catch {
    /* 禁用存储时跟随系统偏好 */
  }
  return !reducedMotion.matches;
}

export function useSiteMotion() {
  const [motion, setMotion] = useState(initialMotion);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = String(motion);
  }, [motion]);
  function changeMotion(enabled: boolean) {
    setMotion(enabled);
    try {
      sessionStorage.setItem(motionKey, String(enabled));
    } catch {
      /* 当前页面的开关仍生效 */
    }
  }

  useEffect(() => {
    const sync = () => changeMotion(!reducedMotion.matches);
    reducedMotion.addEventListener("change", sync);
    return () => reducedMotion.removeEventListener("change", sync);
  }, []);

  return { motion, changeMotion };
}
