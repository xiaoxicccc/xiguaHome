import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useSiteTheme } from "./SiteTheme";
import { Background, BackTop, Notification } from "animal-island-ui";
import TipLayer from "./common/TipLayer";
import PageLoader from "./common/PageLoader";
import SiteHeader from "./profile/SiteHeader";
import { useSiteMotion } from "../hooks/useSiteMotion";
import { preloadStaticData } from "../data/staticData";
import ScrollToTop from "../router/ScrollToTop";

export default function AppShell() {
  const { pathname } = useLocation();
  const { island } = useSiteTheme();
  const music = pathname === "/music";
  const effects = useSiteMotion();
  useEffect(() => {
    void preloadStaticData().catch(() => undefined);
  }, []);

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
    <>
      <ScrollToTop />
      {pathname === "/" ? (
        <Outlet context={effects} />
      ) : (
        <div className={music ? "app-shell is-music" : "app-shell is-arena"}>
          {island && <Background className="island-wallpaper" aria-hidden="true" />}
          <SiteHeader />
          <main className="site-main">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
          {!music && (
            <>
              <footer className="site-footer">
                西瓜的家 · 非官方粉丝作品 · 数据来自 AramKit 公开接口
              </footer>
              <Suspense fallback={null}>
                <TipLayer />
              </Suspense>
              <BackTop />
            </>
          )}
        </div>
      )}
    </>
  );
}
