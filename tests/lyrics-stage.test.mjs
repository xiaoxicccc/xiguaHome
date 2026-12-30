// node --test tests/lyrics-stage.test.mjs (Node 24)
import test from "node:test";
import { runnerImport } from "vite";
import { verifyUpstream } from "../vendor/folia/source.mjs";
import assert from "node:assert/strict";
import { parseLyrics } from "../src/lib/lrc.ts";
import { buildStageLines, STAGE_THEMES } from "../src/lib/lyricsStage.ts";

const {
  module: { prepareLines },
} = await runnerImport("./vendor/folia/lines.ts");

test("上游源码一致，选择器与所有原版入口一一对应", () => {
  const files = verifyUpstream();
  const entries = files.flatMap(
    (file) => file.match(/^src\/components\/visualizer\/([^/]+)\/entry\.tsx$/)?.[1] ?? [],
  );
  const keys = new Set(STAGE_THEMES.map((t) => t.key));
  assert.deepEqual(keys, new Set(entries));
  assert.equal(keys.size, 20);
  assert.equal(keys.size, STAGE_THEMES.length);
});
test("保留增强型 LRC 时间，包括句末时间戳", () => {
  const lines = buildStageLines(
    parseLyrics("[00:01.00]<00:01.00>海<00:01.25>浪<00:03.90>", "[00:01.00]Wave"),
    12,
  );
  assert.deepEqual(
    prepareLines(lines, 12).find((line) => line.fullText === "海浪").words,
    lines[0].words,
  );
  assert.equal(lines[0].fullText, "海浪");
  assert.equal(lines[0].translation, "Wave");
  assert.deepEqual(lines[0].words, [
    { text: "海", startTime: 1, endTime: 1.25 },
    { text: "浪", startTime: 1.25, endTime: 3.9 },
  ]);
});
test("无逐词时间、时间倒序和短句都能生成有效单调时间轴", () => {
  const lines = buildStageLines(
    parseLyrics("[00:02]<00:02.10>甲<00:02.00>乙\n[00:02.22]天空\n[00:04]最后一句"),
    5,
  );
  for (const line of prepareLines(lines, 5)) {
    assert.ok(!line.fullText.includes("<"));
    assert.ok(line.words.at(-1).endTime <= line.endTime);
    for (const word of line.words) assert.ok(word.startTime < word.endTime && word.endTime <= 5);
  }
  assert.equal(lines[0].endTime, 2.22);
});
test("没有时间轴的文本不伪造同步时间", () => {
  assert.deepEqual(parseLyrics("仅供测试"), { plain: ["仅供测试"], synced: [] });
});

test("普通 LRC 使用原版逐字时间与间奏", () => {
  const source = buildStageLines(parseLyrics("[00:00]小岛\n[00:03]汽水\n[00:23]风"), 27);
  const lines = prepareLines(source, 27);
  assert.equal(lines[0].estimatedWordTiming, true);
  assert.deepEqual(
    lines[0].words.map((w) => w.text),
    ["小", "岛"],
  );
  assert.equal(lines[0].words.at(-1).endTime, 3 * 0.9);
  assert.equal(lines[1].endTime, 6);
  assert.ok(lines.length > source.length);
});
