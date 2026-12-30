import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { BackTop, Background, Cursor, Footer, Notification } from "animal-island-ui";
import TipLayer from "../components/common/TipLayer";
import { ArrowLeftIcon } from "./profile/profileIcons";

export default function AppShell() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isMusic = pathname === "/music";
  // 英雄详情返回英雄排行所在的 tab，其余页面返回主页
  const backTo = pathname.startsWith("/champion/") ? "/arenas?tab=champions" : "/";

  // 禁用右键
  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      Notification.warning("为了更好的体验，本站禁止右键~");
    };

    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  return (
    <Cursor type="default" className="app-cursor">
      <Background type="sprinkles" className="app-bg">
        <div className={`app-shell${isHome ? " is-home" : ""}${isMusic ? " is-music" : ""}`}>
          <main className="site-main">
            {/* 去掉整条顶栏，功能页只在内容区左上角保留返回按钮 */}
            {!isHome ? (
              <Link to={backTo} className="page-back-btn" aria-label="返回">
                <ArrowLeftIcon />
                <span>返回</span>
              </Link>
            ) : null}
            <Outlet />
          </main>

          <Footer text="西瓜的家 · 非官方粉丝作品 · 数据来自 AramKit 公开接口" className="site-footer" />
          <TipLayer />
          <BackTop />
        </div>
      </Background>
    </Cursor>
  );
}
