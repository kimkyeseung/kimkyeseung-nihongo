// 단어 상세의 표제어를 한자로 쓸지 가나로 쓸지. 순수 함수 — 한자 목록은 인자로 받는다.
//
// 姪(めい)처럼 상용한자 밖의 글자가 든 단어나, 下さい(ください)처럼 사전이 "보통 가나로 쓴다"(JMDict `uk`)고
// 표시한 단어는 일본에서도 가나로 쓴다. 그걸 큰 글씨 한자로 보여주면 학습자는 그 표기를 외운다 — 표제어는
// 가나로, 한자는 "이렇게도 쓴다"로만 보여준다(사용자 요청).
import type { WordEntry } from "../types/dictionary";

export type KanaHeadwordReason = "usually-kana" | "non-joyo";

// 々(같은 글자 되풀이)·〆·ヶ는 Script=Han이거나 그 근처지만 한자 한 글자가 아니다.
const NOT_A_KANJI = new Set(["々", "〆", "ヶ", "ヵ", "〇"]);
const HAN = /\p{Script=Han}/u;

/** 상용한자 밖의 한자(앱 한자 목록에 없는 글자). */
export function nonJoyoKanji(word: string, isJoyo: (ch: string) => boolean): string[] {
  return [...new Set([...word].filter((ch) => HAN.test(ch) && !NOT_A_KANJI.has(ch) && !isJoyo(ch)))];
}

/**
 * 표제어를 가나로 써야 하면 그 이유, 아니면 null. 읽기가 없으면(가나뿐인 단어) 바꿀 것이 없다.
 * 앱 한자 목록(`kanji.json`)은 상용한자 2,136자에서 한 자 빠진 2,135자라 "상용한자인가"로 쓴다.
 */
export function kanaHeadwordReason(
  entry: Pick<WordEntry, "word" | "reading" | "usuallyKana">,
  isJoyo: (ch: string) => boolean
): KanaHeadwordReason | null {
  if (!entry.reading || entry.reading === entry.word || !HAN.test(entry.word)) return null;
  if (entry.usuallyKana) return "usually-kana";
  if (nonJoyoKanji(entry.word, isJoyo).length > 0) return "non-joyo";
  return null;
}
