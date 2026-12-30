/**
 * 分句逻辑移植并精简自 Folia（AGPL-3.0）的 sentenceLayout.ts：
 * 先按标点、括号、空白拆分，不足目标行数时再按最长片段折半，过多时合并最短相邻片段。
 */
const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const PUNCTUATION_REGEX = /[，。；！？、…·.,;!?]+/g;
const BRACKET_PAIRS: Array<[string, string]> = [
  ["「", "」"],
  ["『", "』"],
  ["《", "》"],
  ["【", "】"],
  ["（", "）"],
  ["(", ")"],
  ["[", "]"],
  ['"', '"'],
];

function splitByPunctuation(text: string): string[] {
  const matches = [...text.matchAll(PUNCTUATION_REGEX)];
  if (!matches.length) return [text];
  const result: string[] = [];
  let lastIndex = 0;
  for (const match of matches) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const spaceMatch = text.slice(end).match(/^\s+/);
    const trailingSpaces = spaceMatch ? spaceMatch[0] : "";
    const before = text.slice(lastIndex, start);
    const punct = match[0] + trailingSpaces;
    if (before) result.push(before + punct);
    else if (result.length) result[result.length - 1] += punct;
    else result.push(punct);
    lastIndex = end + trailingSpaces.length;
  }
  if (lastIndex < text.length) result.push(text.slice(lastIndex));
  return result.filter(Boolean);
}

function splitByBrackets(text: string): string[] {
  let best: { start: number; end: number } | null = null;
  for (const [open, close] of BRACKET_PAIRS) {
    const start = text.indexOf(open);
    if (start === -1) continue;
    const closeIndex = text.indexOf(close, start + open.length);
    if (closeIndex === -1) continue;
    const end = closeIndex + close.length;
    if (!best || start < best.start || (start === best.start && end > best.end)) {
      best = { start, end };
    }
  }
  if (!best) return [text];
  const parts: string[] = [];
  const before = text.slice(0, best.start);
  const paired = text.slice(best.start, best.end);
  const after = text.slice(best.end);
  if (before) parts.push(...splitByBrackets(before));
  parts.push(paired);
  if (after) parts.push(...splitByBrackets(after));
  return parts.filter(Boolean);
}

function splitBySpaces(text: string): string[] {
  if (!/\s/.test(text)) return [text];
  const parts = text.match(/\S+\s*/g);
  return parts && parts.length > 1 ? parts : [text];
}

function splitLongestPart(parts: string[]): boolean {
  let targetIndex = -1;
  let targetLength = 0;
  parts.forEach((part, index) => {
    if (part.length > targetLength && part.length > 2) {
      targetLength = part.length;
      targetIndex = index;
    }
  });
  if (targetIndex < 0) return false;

  const target = parts[targetIndex];
  const middle = Math.floor(target.length / 2);
  let splitAt = middle;

  // 优先在英文空格或 CJK 字间自然断开
  const leftSpace = target.lastIndexOf(" ", middle);
  const rightSpace = target.indexOf(" ", middle);
  if (leftSpace > 1 && middle - leftSpace <= 4) splitAt = leftSpace + 1;
  else if (rightSpace > middle && rightSpace - middle <= 4) splitAt = rightSpace + 1;
  else if (/[A-Za-z0-9]/.test(target[middle - 1]) && /[A-Za-z0-9]/.test(target[middle])) {
    let back = middle;
    while (back > 0 && /[A-Za-z0-9]/.test(target[back - 1])) back -= 1;
    if (back > 0) splitAt = back;
  }
  if (splitAt <= 0 || splitAt >= target.length) splitAt = middle;
  if (CJK_REGEX.test(target) || /[A-Za-z0-9]/.test(target)) {
    parts.splice(targetIndex, 1, target.slice(0, splitAt), target.slice(splitAt));
    return true;
  }
  return false;
}

function mergeToCount(parts: string[], targetCount: number): string[] {
  const merged = [...parts];
  while (merged.length > targetCount) {
    let bestIndex = 0;
    let shortest = Infinity;
    for (let index = 0; index < merged.length - 1; index += 1) {
      const length = merged[index].length + merged[index + 1].length;
      if (length < shortest) {
        shortest = length;
        bestIndex = index;
      }
    }
    merged.splice(bestIndex, 2, merged[bestIndex] + merged[bestIndex + 1]);
  }
  return merged;
}

/** 按目标行数把一句歌词拆成 1-4 个片段，尽量保持标点完整 */
export function splitIntoSentences(text: string, targetCount: number): string[] {
  if (targetCount <= 1 || !text) return [text];
  let parts: string[] = [text];
  const levels = [splitByPunctuation, splitByBrackets, splitBySpaces];
  for (const splitter of levels) {
    if (parts.length >= targetCount) break;
    parts = parts.flatMap((part) => splitter(part));
  }
  let guard = 0;
  while (parts.length < targetCount && guard < 8) {
    guard += 1;
    if (!splitLongestPart(parts)) break;
  }
  if (parts.length > targetCount) parts = mergeToCount(parts, targetCount);
  return parts.filter(Boolean);
}
