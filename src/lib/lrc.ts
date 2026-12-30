export interface LyricLine {
  time: number;
  text: string;
  translated?: string;
  wordMarks?: { text: string; time: number }[];
}

export interface ParsedLyrics {
  synced: LyricLine[];
  plain: string[];
}

interface CollectedLyrics {
  timed: Map<number, string>;
  plain: string[];
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const META_TAG = /^\[[a-zA-Z#]+:[^\]]*\]$/;

/** 提取带时间标签的歌词行与无时间轴的纯文本歌词 */
function collectLyrics(source: string): CollectedLyrics {
  const timed = new Map<number, string>();
  const plain: string[] = [];
  for (const raw of source.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    const tag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    const times: number[] = [];
    let match: RegExpExecArray | null = tag.exec(line);
    while (match) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] ? Number(`0.${match[3]}`) : 0;
      times.push(minutes * 60 + seconds + fraction);
      match = tag.exec(line);
    }

    const text = line.replace(TIME_TAG, "").trim();
    if (!times.length) {
      if (text && !META_TAG.test(line)) plain.push(line);
      continue;
    }
    if (!text) continue;
    for (const time of times) {
      const key = Math.round(time * 100);
      if (!timed.has(key)) timed.set(key, text);
    }
  }
  return { timed, plain };
}

const WORD_TIME = /<(\d{1,3}):([0-5]?\d)(?:[.:](\d{1,3}))?>/g;

// Enhanced LRC 的末尾空标签也有意义，它是前一词的结束时间。
function parseWordMarks(raw: string, start: number) {
  const parts = [...raw.matchAll(WORD_TIME)];
  if (!parts.length) return { text: raw };
  const text = raw.replace(WORD_TIME, "").trim();
  const marks = parts.map((m, i) => ({
    time: Number(m[1]) * 60 + Number(m[2]) + Number("0." + (m[3] || "0")),
    text: raw.slice(m.index! + m[0].length, parts[i + 1]?.index).trim(),
  }));
  const prefix = raw.slice(0, parts[0].index).trim();
  if (prefix) marks.unshift({ time: start, text: prefix });
  if (marks[0].time < start - 0.01 || marks.some((m, i) => i > 0 && m.time <= marks[i - 1].time))
    return { text };
  return { text, wordMarks: marks };
}

/** 解析普通或增强型 LRC，按行时间合并翻译。 */
export function parseLyrics(lrc: string, translated = ""): ParsedLyrics {
  const main = collectLyrics(lrc);
  const translation = collectLyrics(translated).timed;
  const synced = [...main.timed.entries()]
    .map(([key, text]) => ({
      time: key / 100,
      ...parseWordMarks(text, key / 100),
      translated: translation.get(key)?.replace(WORD_TIME, ""),
    }))
    .filter((line) => line.text)
    .sort((a, b) => a.time - b.time);
  return synced.length ? { synced, plain: [] } : { synced: [], plain: main.plain };
}
