// 대문 "오늘의 학습"의 **오늘의 단어**. 지금 단원의 급수에서 하루에 한 단어를 고른다.
//
// LLM을 쓰지 않는다 — 단어·읽기·뜻은 사전 데이터, 고르는 건 날짜 산수다. 후보는 레벨 진단 어휘 영역과
// 같은 `buildVocabPool`(급수·흔한 단어·한국어 뜻·짧은 뜻·문법 설명 아님·표기 하나뿐)이다 — 그 필터를
// 거쳐야 「어간의 하나」 같은 "뜻"이 오늘의 단어로 뜨지 않는다.
//
// 틀려도 콘솔은 조용하다(엉뚱한 급수, 매일 같은 단어, 담자마자 바뀌는 단어). `wordOfDay.test.ts`가
// 실제 사전으로 고정한다. 사전(7.7MB)을 import하지 않는다 — 데이터는 인자로 받는다.

import type { CurriculumLevelId } from "../types/curriculum";
import type { WordEntry } from "../types/dictionary";
import type { JlptLevel } from "../types/jlpt";

/** 급수별 후보(`buildVocabPool`의 결과와 같은 모양). */
export type WordOfDayPool = Readonly<Record<JlptLevel, readonly WordEntry[]>>;

const HIRAGANA_ONLY = /^[぀-ゟ]+$/;

/**
 * `YYYY-MM-DD` → 1970-01-01부터 센 날 수. 로컬 날짜 문자열의 숫자를 그대로 세므로 시간대가 끼지
 * 않는다(달력 칸을 UTC로 자르면 하루씩 밀린다 — studyCalendar와 같은 함정). 모양이 틀리면 null.
 */
export function dayNumber(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return Math.round(ms / 86_400_000);
}

/** Pre-N5 후보의 읽기 길이 상한. 가나를 막 배우는 사람이 한 번에 읽을 만한 길이. */
const PRE_N5_READING_MAX = 4;

/**
 * 후보 고르기. 지금 단원의 급수 그대로다.
 * - **Pre-N5는 N5 단어 중 읽기가 짧은 히라가나인 것** — 가나를 배우는 사람은 한자 대신 위에 달린 후리가나를
 *   읽으므로, 오늘의 단어가 곧 가나 읽기 연습이 된다. (히라가나로만 *쓰는* N5 단어는 후보 중 4개뿐이라 쓸 수 없었다.)
 * - 커리큘럼을 다 끝냈으면(null) N1.
 */
export function wordOfDayCandidates(pool: WordOfDayPool, level: CurriculumLevelId | null): readonly WordEntry[] {
  if (level === "Pre-N5") {
    return pool.N5.filter((w) => w.reading.length <= PRE_N5_READING_MAX && HIRAGANA_ONLY.test(w.reading));
  }
  return pool[level ?? "N1"];
}

/**
 * 이미 단어장에 있는 단어 — **오늘이 시작되기 전에 담은 것만** 센다. 오늘 담은 단어까지 빼면 오늘의
 * 단어를 단어장에 담는 순간 카드의 단어가 다른 단어로 바뀐다.
 */
export function knownWordIds(
  entries: Iterable<{ wordId: string; addedAt: number }>,
  todayKey: string
): Set<string> {
  const [y, m, d] = todayKey.split("-").map(Number);
  const startOfToday = new Date(y, m - 1, d).getTime();
  const ids = new Set<string>();
  for (const entry of entries) if (entry.addedAt < startOfToday) ids.add(entry.wordId);
  return ids;
}

/** 문자열 → 32비트 씨앗(FNV-1a). */
function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 씨앗이 같으면 늘 같은 수열(mulberry32). */
function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 날짜와 상관없이 **늘 같은 순서**로 섞는다. id로 먼저 줄 세워 사전 배열 순서가 바뀌어도 흔들리지 않게.
 * 사전 순서 그대로 하루씩 넘기면 あ로 시작하는 단어만 한 달 내내 나온다.
 */
function stableOrder(words: readonly WordEntry[]): WordEntry[] {
  const out = [...words].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const random = seededRandom(hashSeed("word-of-day"));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 오늘의 단어. 섞어 둔 순서에서 이미 아는 단어를 빼고 **날 수 번째**를 고른다 — 그래서
 * - 같은 날에는 몇 번을 열어도(새로고침·다른 탭) 같은 단어다,
 * - 단어장이 그대로면 다음 날은 그다음 단어라 후보를 한 바퀴 돌 때까지 겹치지 않는다,
 * - 다 아는 단어뿐이면 아는 단어라도 낸다(빈 카드보다 복습이 낫다).
 *
 * 한계: 오늘 이전에 담은 단어를 오늘 단어장에서 지우면 후보 수가 바뀌어 오늘의 단어도 바뀐다.
 */
export function pickWordOfDay(
  candidates: readonly WordEntry[],
  todayKey: string,
  known: ReadonlySet<string> = new Set()
): WordEntry | null {
  const day = dayNumber(todayKey);
  if (day === null || candidates.length === 0) return null;
  const order = stableOrder(candidates);
  const fresh = order.filter((w) => !known.has(w.id));
  const list = fresh.length > 0 ? fresh : order;
  return list[day % list.length];
}
