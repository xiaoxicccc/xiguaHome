import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

const ThemeContext = createContext({ island: true, toggleTheme: () => {} });
export const useSiteTheme = () => useContext(ThemeContext);

// 主题参数放在 # 前，路由和查询条件切换时始终保留当前配色。
export function SiteTheme({ children }: { children: ReactNode }) {
  const [island, setIsland] = useState(
    () => new URLSearchParams(location.search).get("theme") !== "night",
  );
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = island ? "island" : "night";
  }, [island]);

  function toggleTheme() {
    const update = () => {
      const url = new URL(location.href);
      url.searchParams.set("theme", island ? "night" : "island");
      history.replaceState(history.state, "", url);
      flushSync(() => setIsland(!island));
    };
    if (document.startViewTransition && document.documentElement.dataset.motion === "true") {
      document.startViewTransition(update);
    } else update();
  }

  return <ThemeContext.Provider value={{ island, toggleTheme }}>{children}</ThemeContext.Provider>;
}
