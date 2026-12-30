import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "animal-island-ui/style";
import "./styles/theme.css";
import App from "./App";
import { registerGsap } from "./animations/gsap";

import "./styles/night.css";
import "./styles/island.css";
import { SiteTheme } from "./components/SiteTheme";

registerGsap();

const root = document.getElementById("root");
if (!root) throw new Error("缺少 #root 挂载节点");

createRoot(root).render(
  <StrictMode>
    <SiteTheme>
      <App />
    </SiteTheme>
  </StrictMode>,
);
