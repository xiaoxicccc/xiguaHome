import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

const root = import.meta.dirname;
export const commit = "dee99ca420944f16d0f54c6a318ccfe04f7654ce";
const expected = "cc2a90c32bbbc2a9082d53213977fb00bc74d29edd199e8ad90725496cb3e389";

// These paths and bytes were checked against git ls-tree -r at the pinned revision.
export function verifyUpstream() {
  const base = join(root, "upstream");
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== ".DS_Store")
    .map((entry) =>
      relative(base, join(entry.parentPath ?? entry.path, entry.name))
        .split(sep)
        .join("/"),
    )
    .sort();
  const digest = createHash("sha256");
  for (const file of files) {
    const hash = createHash("sha256")
      .update(readFileSync(join(base, file)))
      .digest("hex");
    digest.update(file + "\0" + hash + "\n");
  }
  if (digest.digest("hex") !== expected) {
    throw new Error("Folia 的上游文件与 " + commit + " 不符，请检查 vendor/folia/upstream");
  }
  return files;
}

// Explicit allowlist. No user data, .env, dependencies or unrelated project sources.
export function sourceBundle() {
  const files = verifyUpstream().map((path) => "vendor/folia/upstream/" + path);
  files.push(
    ...[
      "audio.ts",
      "bridge.tsx",
      "contract.ts",
      "index.html",
      "lines.ts",
      "package.json",
      "README.md",
      "source.mjs",
      "tsconfig.json",
      "vite.config.mjs",
    ].map((path) => "vendor/folia/" + path),
    "src/components/lyrics-stage/FoliaFrame.tsx",
    "src/lib/lyricsStage.ts",
    "src/lib/lrc.ts",
    "src/api/types.ts",
    "package.json",
    "package-lock.json",
  );
  const entries = Object.fromEntries(
    files.map((path) => [path, readFileSync(join(root, "../..", path))]),
  );
  return zipSync(entries, { level: 2 });
}
