import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Card, Skeleton } from "animal-island-ui";
import { fetchPlayer, PlayerNotFoundError } from "../api/client";
import type { PlayerData } from "../api/types";
import { useAppear } from "../animations/gsap";
import SearchHero from "../components/home/SearchHero";
import PlayerResult from "../components/home/PlayerResult";
import { SourceNote } from "../components/common/ui";
import { DEFAULT_PLAYER } from "../lib/constants";
import { parseRiotId } from "../lib/format";
import { useRecentPlayers } from "../hooks/useRecentPlayers";
import type { PosterModel } from "../components/poster/drawPoster";

// 海报依赖 canvas 绘制，按需加载
const PosterModal = lazy(() => import("../components/poster/PosterModal"));

type Status = "idle" | "loading" | "error" | "ready";

// 切换 tabs 再回到查分时复用上次结果，避免重新请求闪烁
let lastPlayer: { gameName: string; tagLine: string; data: PlayerData } | null = null;

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [input, setInput] = useState("");
  const [hint, setHint] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [player, setPlayer] = useState<PlayerData | null>(null);
  const [posterModel, setPosterModel] = useState<PosterModel | null>(null);
  const [posterOpen, setPosterOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const { recent, push, remove, clear } = useRecentPlayers();

  useAppear(resultRef, [player]);

  const runSearch = useCallback(
    async (gameName: string, tagLine: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("loading");
      setError("");

      try {
        const data = await fetchPlayer(gameName, tagLine, controller.signal);
        if (controller.signal.aborted) return;
        lastPlayer = { gameName: data.gameName, tagLine: data.tagLine, data };
        setPlayer(data);
        setStatus("ready");
        push(data.gameName, data.tagLine);
        setSearchParams(
          { gameName: data.gameName, tagLine: data.tagLine },
          { replace: true },
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setPlayer(null);
        setError(
          err instanceof PlayerNotFoundError
            ? err.message
            : "网络似乎不太稳定，请稍后重试。",
        );
        setStatus("error");
      }
    },
    [push, setSearchParams],
  );

  // 首次进入：优先读取链接里的账号，否则展示默认账号
  useEffect(() => {
    const gameName = searchParams.get("gameName");
    const tagLine = searchParams.get("tagLine");
    const target = gameName && tagLine ? { gameName, tagLine } : DEFAULT_PLAYER;
    setInput(`${target.gameName}#${target.tagLine}`);
    const cached = lastPlayer;
    if (cached && cached.gameName === target.gameName && cached.tagLine === target.tagLine) {
      setPlayer(cached.data);
      setStatus("ready");
    } else {
      void runSearch(target.gameName, target.tagLine);
    }
    // 返回主页后，未结束的查询不能再通过 setSearchParams 跳回查分页。
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = () => {
    const parsed = parseRiotId(input);
    if (!parsed) {
      setHint("请输入「昵称#编号」的完整格式，例如 南京小野猫#17566。");
      return;
    }
    setHint("");
    void runSearch(parsed.gameName, parsed.tagLine);
  };

  const handleSelectPlayer = (gameName: string, tagLine: string) => {
    setInput(`${gameName}#${tagLine}`);
    setHint("");
    window.scrollTo({ top: 0, behavior: "smooth" });
    void runSearch(gameName, tagLine);
  };

  const handleJumpRecent = (item: string) => {
    const parsed = parseRiotId(item);
    if (!parsed) return;
    setInput(item);
    setHint("");
    void runSearch(parsed.gameName, parsed.tagLine);
  };

  const handleOpenPoster = (model: PosterModel) => {
    setPosterModel(model);
    setPosterOpen(true);
  };

  return (
    <div className="home">
      <SearchHero
        value={input}
        onChange={setInput}
        onSubmit={handleSubmit}
        loading={status === "loading"}
        hint={hint}
        recent={recent}
        onJumpRecent={handleJumpRecent}
        onRemoveRecent={remove}
        onClearRecent={clear}
      />

      <div className="result-area" ref={resultRef}>
        {status === "loading" ? (
          <Card className="player-card">
            <div className="skeleton-stack">
              <Skeleton variant="text" width="38%" />
              <Skeleton variant="rect" heightValue={96} />
              <Skeleton variant="paragraph" rows={3} />
            </div>
          </Card>
        ) : null}

        {status === "error" ? (
          <div className="error-card" role="alert">
            <div>
              <h3>没有查到这名玩家</h3>
              <p>{error}</p>
              <Button onClick={handleSubmit}>重新查询</Button>
            </div>
          </div>
        ) : null}

        {status === "ready" && player ? (
          <PlayerResult
            player={player}
            onSelectPlayer={handleSelectPlayer}
            onOpenPoster={handleOpenPoster}
          />
        ) : null}
      </div>

      <SourceNote>数据来自第三方服务 AramKit 的公开接口，非腾讯官方数据，仅供娱乐参考。</SourceNote>

      {posterOpen && posterModel ? (
        <Suspense fallback={null}>
          <PosterModal
            open={posterOpen}
            model={posterModel}
            onClose={() => setPosterOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
