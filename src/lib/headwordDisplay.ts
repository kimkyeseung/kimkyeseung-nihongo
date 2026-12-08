// 화면에 그릴 표제어 — `headword.ts`의 판단을 앱 한자 목록(kanji.json)으로 돌린다.
// 순수 판단은 headword.ts(테스트 있음)에 두고, 여기는 한자 목록을 붙여 주는 창구다. 사전 목록·단어장·
// 단어 뜻 다이얼로그·단어 상세가 같은 표제어를 쓰도록 한 곳에 모았다(한 자리만 한자로 남으면 조용히 어긋난다).
import type { WordEntry } from "../types/dictionary";
import { getKanjiEntry } from "./kanji";
import { kanaHeadwordReason, type KanaHeadwordReason } from "./headword";

export const isAppKanji = (ch: string) => Boolean(getKanjiEntry(ch));

export type HeadwordDisplay = {
  /** 크게 쓸 표기. 가나로 쓰는 단어면 읽기. */
  main: string;
  /** 옆에 작게 붙일 것 — 보통은 읽기, 가나로 쓰는 단어면 한자 표기. 같으면 null. */
  sub: string | null;
  kanaReason: KanaHeadwordReason | null;
};

export function headwordDisplay(entry: Pick<WordEntry, "word" | "reading" | "usuallyKana">): HeadwordDisplay {
  const kanaReason = kanaHeadwordReason(entry, isAppKanji);
  if (kanaReason) return { main: entry.reading, sub: entry.word, kanaReason };
  return { main: entry.word, sub: entry.reading && entry.reading !== entry.word ? entry.reading : null, kanaReason };
}
