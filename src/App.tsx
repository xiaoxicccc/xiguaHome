import { lazy } from "react";
import {
  Navigate,
  Route,
  createHashRouter,
  createRoutesFromElements,
  RouterProvider,
} from "react-router-dom";
import AppShell from "./components/AppShell";
import ArenaPage from "./pages/ArenaPage";
import LyricsPreview from "./components/lyrics-stage/LyricsPreview";
import MusicPage from "./pages/MusicPage";
import ProfilePage from "./pages/ProfilePage";

// 英雄详情与海报按需加载，控制首屏体积
const ChampionPage = lazy(() => import("./pages/ChampionPage"));

const router = createHashRouter(
  createRoutesFromElements(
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
      <Route path="music/preview" element={<LyricsPreview />} />
      <Route path="champion/:id" element={<ChampionPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  ),
);

export default function App() {
  return <RouterProvider router={router} />;
}
