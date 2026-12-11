// 한자의 한국어 훈음(水 → 물 수) — `src/data/kanji-hun.json`(손으로 쓴 데이터, 앱 한자 전부).
// 순수 함수만 둔다(데이터는 kanji.ts가 KanjiEntry에 붙인다).
import type { KanjiEntry, KanjiHun } from "../types/kanji";

/** "물 수" — 훈음이 여럿이면 쉼표로(行 → 다닐 행, 항렬 항). 없으면 null. */
export function formatHun(hun: KanjiHun | undefined, max = Infinity): string | null {
  if (!hun || hun.hun.length === 0) return null;
  return hun.hun
    .slice(0, max)
    .map(([meaning, sound]) => `${meaning} ${sound}`)
    .join(", ");
}

/** 격자 칸처럼 좁은 자리 — 첫 훈음, 없으면 한국 한자음. */
export function shortKoreanLabel(entry: KanjiEntry): string | null {
  return formatHun(entry.koreanMeaning, 1) ?? entry.koreanReading[0] ?? null;
}
