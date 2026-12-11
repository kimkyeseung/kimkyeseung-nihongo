// 한자 훈음(`kanji-hun.json`)은 손으로 쓴 데이터다(N5~N1 전체, 위키낱말사전으로 대조). 틀려도 콘솔은 조용하고
// 학습자는 화면의 훈음을 그대로 외운다 — 그래서 "음"을 KANJIDIC2의 한국 한자음과 맞춰 본다.
// 엉뚱한 글자 줄에 들어간 훈음(水 줄에 "불 화")은 음이 안 맞아서 여기서 걸린다.
import { describe, expect, it } from "vitest";
import hunData from "../data/kanji-hun.json";
import kanjiData from "../data/kanji.json";
import type { KanjiEntry, KanjiHun } from "../types/kanji";
import { formatHun, shortKoreanLabel } from "./kanjiHun";
import { getKanjiEntry } from "./kanji";
import { searchKanji } from "./kanjiSearch";

const hun = hunData as unknown as Record<string, KanjiHun>;
const kanji = kanjiData as KanjiEntry[];
const COVERED = new Set(["N5", "N4", "N3", "N2", "N1"]);

/**
 * KANJIDIC2의 한국 한자음에 없는 음을 쓴 글자 — 일본 신자체가 다른 글자를 합친 경우다.
 * 한 줄씩 이유를 적고, 여기 없는 불일치는 실수로 본다.
 */
const SOUND_NOT_IN_KANJIDIC: Record<string, string[]> = {
  台: ["대"], // 臺(대 대)를 합쳤다 — 일본어의 台는 거의 이 뜻이다. KANJIDIC2는 태/이만
  楽: ["락"], // 즐길 락(楽しい). KANJIDIC2는 악만
  予: ["예"], // 豫(미리 예)를 합쳤다 — 予定·予約. KANJIDIC2는 여만
  担: ["담"], // 擔(멜 담)을 합쳤다 — 担当·負担. KANJIDIC2는 단만
  胆: ["담"], // 膽(쓸개 담)을 합쳤다 — 大胆. KANJIDIC2는 단만
  唇: ["순"], // 脣(입술 순)을 합쳤다 — 唇은 본래 놀랄 진. KANJIDIC2는 진만
  斉: ["제"], // 齊(가지런할 제)의 신자체 — 一斉. KANJIDIC2는 자/체/채만
  壊: ["괴"], // 무너질 괴 — KANJIDIC2가 「쾨」로 적었다(오기)
};

const HANGUL_WORDS = /^[가-힣]+(?: [가-힣]+)*$/;

describe("kanji-hun.json", () => {
  it("N5~N1 한자를 빠짐없이, 그 밖은 담지 않는다", () => {
    const want = kanji.filter((k) => COVERED.has(k.jlptLevel)).map((k) => k.kanji);
    expect(want.filter((c) => !hun[c])).toEqual([]);
    expect(Object.keys(hun).filter((c) => !want.includes(c))).toEqual([]);
  });

  it("훈과 음은 한글이고, 음은 한 글자다", () => {
    for (const [char, { hun: pairs, ja }] of Object.entries(hun)) {
      expect(pairs.length, char).toBeGreaterThan(0);
      for (const [meaning, sound] of pairs) {
        expect(meaning, char).toMatch(HANGUL_WORDS);
        expect(sound, char).toMatch(/^[가-힣]$/);
      }
      if (ja !== undefined) {
        expect(ja.length, char).toBeGreaterThan(0);
        expect(ja.length, char).toBeLessThanOrEqual(24);
      }
    }
  });

  it("음은 KANJIDIC2의 한국 한자음 중 하나다(예외는 이유와 함께 목록에)", () => {
    const mismatches: string[] = [];
    for (const k of kanji) {
      const pairs = hun[k.kanji]?.hun;
      if (!pairs || k.koreanReading.length === 0) continue; // 収처럼 KANJIDIC2에 음이 없는 글자
      for (const [, sound] of pairs) {
        if (k.koreanReading.includes(sound)) continue;
        if (SOUND_NOT_IN_KANJIDIC[k.kanji]?.includes(sound)) continue;
        mismatches.push(`${k.kanji} ${sound} (KANJIDIC2: ${k.koreanReading.join("/")})`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("예외 목록에는 실제로 불일치하는 글자만 남는다", () => {
    for (const [char, sounds] of Object.entries(SOUND_NOT_IN_KANJIDIC)) {
      const entry = kanji.find((k) => k.kanji === char)!;
      for (const s of sounds) {
        expect(entry.koreanReading, char).not.toContain(s);
        expect(hun[char].hun.map(([, sound]) => sound), char).toContain(s);
      }
    }
  });
});

describe("formatHun / shortKoreanLabel", () => {
  it("훈음을 「훈 음」으로, 여럿이면 쉼표로", () => {
    expect(formatHun(getKanjiEntry("水")!.koreanMeaning)).toBe("물 수");
    expect(formatHun(getKanjiEntry("行")!.koreanMeaning)).toBe("다닐 행, 항렬 항");
    expect(formatHun(getKanjiEntry("行")!.koreanMeaning, 1)).toBe("다닐 행");
    expect(formatHun(undefined)).toBeNull();
  });

  it("훈음이 없으면 한국 한자음으로", () => {
    const n1 = kanji.find((k) => k.jlptLevel === "N1" && k.koreanReading.length > 0)!;
    const bare: KanjiEntry = { ...getKanjiEntry(n1.kanji)!, koreanMeaning: undefined };
    expect(shortKoreanLabel(bare)).toBe(n1.koreanReading[0]);
    expect(shortKoreanLabel(getKanjiEntry("水")!)).toBe("물 수");
    expect(shortKoreanLabel(getKanjiEntry("枠")!)).toBe("벚나무 화");
  });
});

describe("한자 검색의 훈", () => {
  const list = kanji.map((k) => getKanjiEntry(k.kanji)!);

  it("훈으로 찾고, 같은 소리의 한자음 글자가 먼저다", () => {
    const result = searchKanji("물", list).map((k) => k.kanji);
    expect(result[0]).toBe("物"); // 한국 한자음 「물」
    expect(result).toContain("水"); // 훈 「물」
    expect(result.indexOf("水")).toBeLessThan(10);
  });

  it("훈만 있는 말로도 찾는다", () => {
    expect(searchKanji("고양이", list).map((k) => k.kanji)).toContain("猫");
  });
});
