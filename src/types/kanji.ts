import type { JlptLevel } from "./jlpt";

export interface KanjiEntry {
  kanji: string;
  jlptLevel: JlptLevel;
  strokeCount: number | null;
  grade: number | null;
  frequency: number | null;
  onyomi: string[];
  kunyomi: string[];
  koreanReading: string[];
  meaning: string[];
  /** 한국어 훈음(水 → 물 수) — 손으로 쓴 데이터(`kanji-hun.json`), 지금은 N5~N3만. kanji.ts가 붙인다. */
  koreanMeaning?: KanjiHun;
}

/** [훈, 음] 쌍들 + 일본어에서 주로 쓰는 뜻이 한국 훈과 다를 때의 짧은 메모(娘 → 딸). */
export type KanjiHun = { hun: [string, string][]; ja?: string };
