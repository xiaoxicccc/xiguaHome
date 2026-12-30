import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 构建产物直接落到 dist/public，交给 server.mjs 静态托管
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist/public",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // 第三方依赖单独分包，提升缓存命中率
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          island: ["animal-island-ui"],
          gsap: ["gsap", "@gsap/react"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
