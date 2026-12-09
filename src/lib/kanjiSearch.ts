// 한자 검색 — 글자·읽기(음독/훈독, 가나·로마자)·뜻(한국어/영어)·한국 한자음·번호(사용 빈도 순위)·획수.
// 순수 함수다(데이터는 인자로). 틀려도 결과가 0건이 되는 게 아니라 **순서만 엉망이 되어서** 찾던 글자가
// 안 보이는 종류라 테스트로 고정한다(사전의 한글 검색 랭킹과 같은 이유).
import { toHiragana } from "wanakana";
import type { KanjiEntry } from "../types/kanji";

/** 한자 → 한국어 뜻 토막(검색 전용, `kanji-ko-meanings.json`). */
export type KoreanKanjiMeanings = Record<string, string[]>;

const HAN = /\p{Script=Han}/u;
const HANGUL = /\p{Script=Hangul}/u;
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const LATIN_ONLY = /^[a-z][a-z' -]*$/i;
const NUMBER = /^(?:#|no\.?\s*)?(\d{1,4})(?:\s*(?:번|위))?$/i;
const STROKES = /^(\d{1,2})\s*획$/;

/** 결과 상한 — 「일」·「ショウ」처럼 흔한 소리는 수십 자가 걸린다. */
export const KANJI_SEARCH_LIMIT = 120;

const LEVEL_RANK: Record<string, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

function katakanaToHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** KANJIDIC 읽기(`た.べる`, `-び`, `コク`)를 비교용 히라가나 두 벌로 — 통째(たべる)와 어간(た). */
function readingForms(reading: string): { full: string; stem: string } {
  const plain = katakanaToHiragana(reading.replace(/-/g, ""));
  return { full: plain.replace(/\./g, ""), stem: plain.split(".")[0] };
}

type Scored = { entry: KanjiEntry; score: number };

function rankAndTrim(scored: Scored[]): KanjiEntry[] {
  return scored
    .sort(
      (a, b) =>
        a.score - b.score ||
        LEVEL_RANK[a.entry.jlptLevel] - LEVEL_RANK[b.entry.jlptLevel] ||
        (a.entry.frequency ?? 9999) - (b.entry.frequency ?? 9999)
    )
    .slice(0, KANJI_SEARCH_LIMIT)
    .map((s) => s.entry);
}

/** 읽기(히라가나로 맞춘 값) 점수. 0 = 통째로 같음, 1 = 어간(오쿠리가나 앞)이 같음, 2 = 앞부분이 같음. */
function readingScore(entry: KanjiEntry, query: string): number | null {
  let best: number | null = null;
  for (const r of [...entry.onyomi, ...entry.kunyomi]) {
    const { full, stem } = readingForms(r);
    const score = full === query ? 0 : stem === query ? 1 : query.length >= 2 && full.startsWith(query) ? 2 : null;
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

function searchByReading(list: KanjiEntry[], kana: string, offset = 0): Scored[] {
  const out: Scored[] = [];
  for (const entry of list) {
    const score = readingScore(entry, kana);
    if (score !== null) out.push({ entry, score: score + offset });
  }
  return out;
}

/** 한글: 한국 한자음(국)이 먼저, 그다음 훈(나라 — 훈음이 있는 글자), 그다음 한국어 뜻 토막. */
function searchKorean(list: KanjiEntry[], query: string, meanings: KoreanKanjiMeanings): Scored[] {
  const out: Scored[] = [];
  for (const entry of list) {
    let score: number | null = null;
    if (entry.koreanReading.includes(query)) score = 0;
    // 훈(물 → 水)은 단어에서 뽑은 뜻 토막보다 그 한자의 뜻에 가깝다 — 한자음 바로 뒤.
    if (score === null && entry.koreanMeaning?.hun.some(([meaning]) => meaning === query)) score = 0.5;
    const tokens = meanings[entry.kanji] ?? [];
    const index = tokens.indexOf(query);
    // 앞쪽 뜻일수록 그 한자의 대표 뜻이다(빌드가 흔한 단어부터 담는다).
    if (index >= 0) score = Math.min(score ?? Infinity, 1 + Math.min(index, 3) * 0.1);
    // "나라"로 "나라를 세우다" 같은 긴 뜻까지 — 두 글자 이상일 때만(한 글자는 음절만 겹쳐도 걸린다).
    else if (score === null && query.length >= 2 && tokens.some((t) => t.startsWith(query))) score = 2;
    if (score !== null) out.push({ entry, score });
  }
  return out;
}

/** 영어 뜻: 낱말 경계로 — "sun"이 "Sunday"·"sunset"보다 먼저, "an"이 "Japan"에 걸리지 않게. */
function searchEnglish(list: KanjiEntry[], query: string): Scored[] {
  const q = query.toLowerCase();
  const out: Scored[] = [];
  for (const entry of list) {
    let score: number | null = null;
    entry.meaning.forEach((m, i) => {
      const lower = m.toLowerCase();
      const s =
        lower === q
          ? i === 0
            ? 0
            : 0.2
          : new RegExp(`(^|[^a-z])${q.replace(/[^a-z' -]/g, "")}([^a-z]|$)`).test(lower)
            ? 1
            : q.length >= 3 && lower.split(/[^a-z]+/).some((w) => w.startsWith(q))
              ? 2
              : null;
      if (s !== null && (score === null || s < score)) score = s;
    });
    if (score !== null) out.push({ entry, score });
  }
  return out;
}

export function searchKanji(
  rawQuery: string,
  list: KanjiEntry[],
  meanings: KoreanKanjiMeanings = {}
): KanjiEntry[] {
  // 전각 숫자·로마자(２８５, ｋｏｋｕ)도 같게.
  const query = rawQuery.normalize("NFKC").trim();
  if (!query) return [];

  const strokes = query.match(STROKES);
  if (strokes) {
    const n = Number(strokes[1]);
    return rankAndTrim(list.filter((k) => k.strokeCount === n).map((entry) => ({ entry, score: 0 })));
  }

  const number = query.match(NUMBER);
  if (number) {
    const n = Number(number[1]);
    return list.filter((k) => k.frequency === n);
  }

  // 한자가 하나라도 있으면 글자 그대로 — 「国語」를 치면 国·語 순서대로.
  if (HAN.test(query)) {
    const byChar = new Map(list.map((k) => [k.kanji, k]));
    const seen = new Set<string>();
    const out: KanjiEntry[] = [];
    for (const ch of query) {
      const entry = byChar.get(ch);
      if (entry && !seen.has(ch)) {
        seen.add(ch);
        out.push(entry);
      }
    }
    return out;
  }

  if (HANGUL.test(query)) return rankAndTrim(searchKorean(list, query.replace(/\s+/g, ""), meanings));

  if (KANA_ONLY.test(query)) return rankAndTrim(searchByReading(list, katakanaToHiragana(query)));

  if (LATIN_ONLY.test(query)) {
    // 로마자는 읽기(koku → こく)와 영어 뜻(country) 둘 다 될 수 있다. 영어 뜻이 먼저다 — 로마자가 우연히
    // 가나로 바뀌는 영어 낱말(sun → すん)보다, 영어로 친 사람이 더 흔하다.
    const english = searchEnglish(list, query.trim());
    const kana = toHiragana(query.replace(/[\s'-]/g, "").toLowerCase());
    const reading = KANA_ONLY.test(kana) ? searchByReading(list, kana, 0.5) : [];
    const best = new Map<string, Scored>();
    for (const s of [...english, ...reading]) {
      const prev = best.get(s.entry.kanji);
      if (!prev || s.score < prev.score) best.set(s.entry.kanji, s);
    }
    return rankAndTrim([...best.values()]);
  }

  return [];
}
