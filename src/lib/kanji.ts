import kanjiData from "../data/kanji.json";
import kanjiHun from "../data/kanji-hun.json";
import type { KanjiEntry, KanjiHun } from "../types/kanji";
import type { JlptLevel } from "../types/jlpt";

const hunByChar = kanjiHun as unknown as Record<string, KanjiHun>;

// 훈음은 kanji.json(빌드 산출물)과 따로 둔 손 데이터라 여기서 붙인다 — 빌드를 다시 돌려도 사라지지 않게.
export const kanjiList: KanjiEntry[] = (kanjiData as KanjiEntry[]).map((k) =>
  hunByChar[k.kanji] ? { ...k, koreanMeaning: hunByChar[k.kanji] } : k
);

const kanjiByChar = new Map(kanjiList.map((k) => [k.kanji, k]));

export function getKanjiByLevel(level: JlptLevel): KanjiEntry[] {
  return kanjiList.filter((k) => k.jlptLevel === level);
}

export function getKanjiEntry(char: string): KanjiEntry | undefined {
  return kanjiByChar.get(char);
}

/** 글자 순서대로, 앱에 있는 한자만(kanji.json) 한 번씩. */
export function kanjiInText(text: string): KanjiEntry[] {
  const seen = new Set<string>();
  const result: KanjiEntry[] = [];
  for (const ch of text) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    const entry = kanjiByChar.get(ch);
    if (entry) result.push(entry);
  }
  return result;
}

// 단어를 이루는 글자가 전부 (한글 한자음을 아는) 한자일 때만 한자음 조합을 반환한다.
// 食べる처럼 가나가 섞인 고유어 형태는 한자어 독음 개념이 성립하지 않으므로 null.
export function getKoreanReadingForWord(word: string): string | null {
  const readings = [...word].map((ch) => kanjiByChar.get(ch)?.koreanReading[0]);
  if (readings.some((r) => !r)) return null;
  return readings.join("");
}
