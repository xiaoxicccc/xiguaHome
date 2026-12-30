import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

/** 路由切换后回到页面顶部 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
