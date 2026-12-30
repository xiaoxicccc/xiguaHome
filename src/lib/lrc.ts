export interface LyricLine {
  time: number;
  text: string;
  translated?: string;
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

/** 解析 LRC 歌词，并将翻译歌词按时间戳合并到对应行 */
export function parseLyrics(lrc: string, translated = ""): ParsedLyrics {
  const main = collectLyrics(lrc);
  const translation = collectLyrics(translated).timed;
  const synced = [...main.timed.entries()]
    .map(([key, text]) => ({
      time: key / 100,
      text,
      translated: translation.get(key),
    }))
    .sort((a, b) => a.time - b.time);
  return synced.length ? { synced, plain: [] } : { synced: [], plain: main.plain };
}
