import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "animal-island-ui/style";
import "./styles/theme.css";
import "./styles/hmi.css";
import App from "./App";
import { registerGsap } from "./animations/gsap";

registerGsap();

const root = document.getElementById("root");
if (!root) throw new Error("缺少 #root 挂载节点");

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
