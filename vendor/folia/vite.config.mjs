import { defineConfig } from "vite";
import tailwind from "@tailwindcss/postcss";
import { resolve } from "node:path";
import { commit, sourceBundle } from "./source.mjs";

const root = import.meta.dirname;
const src = resolve(root, "upstream/src");
const metadata = {
  __COMMIT_HASH__: commit.slice(0, 7),
  __GIT_BRANCH__: "main",
  __BUILD_REPO__: "chthollyphile/folia-major",
  __BUILD_COMMIT__: commit,
  __BUILD_KIND__: "web",
  __BUILD_HOST__: "",
  __APP_VERSION__: "0.8.6",
  __APP_VERSION_LABEL__: "0.8.6",
  __APP_RELEASE_CHANNEL__: "stable",
  __DOCKER_STACK_VERSION__: "",
  __LYRIC_FALLBACK_PLATFORMS__: [],
  __LYRIC_FALLBACK_KNOWN_PLATFORMS__: [],
  __CONTRIBUTORS__: [],
};

export default defineConfig({
  root,
  logLevel: "warn",
  base: "./",
  publicDir: "upstream/public",
  css: { postcss: { plugins: [tailwind({ base: src })] } },
  esbuild: { jsx: "automatic" },
  resolve: {
    dedupe: ["react", "react-dom", "framer-motion", "three", "pixi.js"],
    alias: {
      "@": src,
      "@folia/folium-source-kit": resolve(root, "upstream/packages/folium-source-kit/src/index.ts"),
      "virtual:folia-locale-zh-TW": resolve(src, "i18n/locales/zh-CN.ts"),
    },
  },
  define: Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [key, JSON.stringify(value)]),
  ),
  assetsInclude: ["**/*.fpx"],
  worker: { format: "es" },
  build: {
    outDir: "../../public/folia-stage",
    emptyOutDir: true,
    target: "es2022",
    reportCompressedSize: false,
    rollupOptions: {
      onwarn(warning, show) {
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes("use client"))
          return;
        show(warning);
      },
    },
  },
  plugins: [
    {
      name: "folia-source",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "source.zip", source: sourceBundle() });
      },
    },
  ],
});
