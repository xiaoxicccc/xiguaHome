import { useCallback, useState } from "react";
import { MAX_RECENT, RECENT_KEY } from "../lib/constants";

function loadRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function saveRecent(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式下存储不可用，忽略即可
  }
}

/** 最近查询记录：去重、最多保留 8 条 */
export function useRecentPlayers() {
  const [recent, setRecent] = useState<string[]>(loadRecent);

  const update = useCallback((next: string[]) => {
    saveRecent(next);
    setRecent(next);
  }, []);

  const push = useCallback(
    (gameName: string, tagLine: string) => {
      const key = `${gameName}#${tagLine}`;
      update([key, ...loadRecent().filter((item) => item !== key)].slice(0, MAX_RECENT));
    },
    [update],
  );

  const remove = useCallback(
    (item: string) => {
      update(loadRecent().filter((entry) => entry !== item));
    },
    [update],
  );

  const clear = useCallback(() => update([]), [update]);

  return { recent, push, remove, clear };
}
