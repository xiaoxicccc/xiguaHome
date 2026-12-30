import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Loading } from "animal-island-ui";
import AppShell from "./components/AppShell";
import PageLoader from "./components/common/PageLoader";
import { AuthProvider } from "./auth/AuthContext";
import ArenaPage from "./pages/ArenaPage";
import LoginPage from "./pages/LoginPage";
import MusicPage from "./pages/MusicPage";
import ProfilePage from "./pages/ProfilePage";
import ScrollToTop from "./router/ScrollToTop";

// 英雄详情与海报按需加载，控制首屏体积
const ChampionPage = lazy(() => import("./pages/ChampionPage"));

export default function App() {
  return (
    <>
      <ScrollToTop />
      <PageLoader />
      <AuthProvider>
        <Suspense fallback={<Loading active type="circle" showBoat={false} tip="正在加载西瓜的家…" />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<ProfilePage />} />
              {/* 海克斯大乱斗相关功能统一收进一个入口，页内用 tabs 切换 */}
              <Route path="arenas" element={<ArenaPage />} />
              <Route path="search" element={<Navigate to="/arenas?tab=search" replace />} />
              <Route path="champions" element={<Navigate to="/arenas?tab=champions" replace />} />
              <Route path="augments" element={<Navigate to="/arenas?tab=augments" replace />} />
              <Route path="augment-rarity" element={<Navigate to="/arenas?tab=rarity" replace />} />
              <Route path="fun-stats" element={<Navigate to="/arenas?tab=fun" replace />} />
              <Route path="items" element={<Navigate to="/arenas?tab=items" replace />} />
              <Route path="music" element={<MusicPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="champion/:id" element={<ChampionPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </>
  );
}
