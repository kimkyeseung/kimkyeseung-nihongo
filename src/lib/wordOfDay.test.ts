import { describe, expect, it } from "vitest";
import { dayNumber, knownWordIds, pickWordOfDay, wordOfDayCandidates } from "./wordOfDay";
import { buildVocabPool } from "./levelTest/questions";
import { shortMeaning } from "./weakReviewQuiz";
import { dictionary } from "./dictionary";
import { JLPT_LEVELS } from "../types/jlpt";

// 틀려도 화면은 그럴듯하다 — 엉뚱한 급수의 단어, 매일 같은 단어, 담자마자 바뀌는 단어가 떠도 콘솔은
// 조용하다. 실제 사전으로 고정한다.

const pool = buildVocabPool(dictionary);

function nextKey(key: string, offset: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

describe("dayNumber", () => {
  it("날짜 문자열을 날 수로 — 달·해가 바뀌는 날도 하루 차이", () => {
    expect(dayNumber("1970-01-01")).toBe(0);
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(dayNumber("2026-12-17")! - dayNumber("2026-12-16")!).toBe(1);
    expect(dayNumber("2027-01-01")! - dayNumber("2026-12-31")!).toBe(1);
    expect(dayNumber("2028-03-01")! - dayNumber("2028-02-29")!).toBe(1);
  });

  it("모양이 틀리거나 없는 날짜면 null", () => {
    expect(dayNumber("")).toBeNull();
    expect(dayNumber("2026-1-5")).toBeNull();
    expect(dayNumber("2026-02-30")).toBeNull();
  });
});

describe("wordOfDayCandidates", () => {
  it("급수마다 한 달은 넉넉히 돌 만큼 있다", () => {
    for (const level of JLPT_LEVELS) expect(wordOfDayCandidates(pool, level).length).toBeGreaterThan(100);
    expect(wordOfDayCandidates(pool, "Pre-N5").length).toBeGreaterThanOrEqual(30);
  });

  it("지금 단원의 급수 단어이고 한국어 뜻이 있다 — 「어간의 하나」 같은 설명은 없다", () => {
    for (const level of JLPT_LEVELS) {
      for (const w of wordOfDayCandidates(pool, level)) {
        expect(w.jlptLevel).toBe(level);
        expect(w.common).toBe(true);
        expect(shortMeaning(w)).toMatch(/[가-힣]/);
        expect(shortMeaning(w)).not.toMatch(/어간의 하나|다음 단어를 만듦/);
      }
    }
  });

  it("Pre-N5는 읽기가 짧은 히라가나인 N5 단어 — 가나를 배우는 사람이 후리가나로 읽을 수 있게", () => {
    for (const w of wordOfDayCandidates(pool, "Pre-N5")) {
      expect(w.jlptLevel).toBe("N5");
      expect(w.reading).toMatch(/^[぀-ゟ]{1,4}$/);
    }
  });

  it("커리큘럼을 다 끝냈으면 N1", () => {
    expect(wordOfDayCandidates(pool, null)).toBe(pool.N1);
  });
});

describe("pickWordOfDay", () => {
  const n5 = wordOfDayCandidates(pool, "N5");

  it("같은 날에는 늘 같은 단어, 다음 날은 다른 단어", () => {
    const today = pickWordOfDay(n5, "2026-12-16");
    expect(today).not.toBeNull();
    expect(pickWordOfDay(n5, "2026-12-16")?.id).toBe(today!.id);
    expect(pickWordOfDay(n5, "2026-12-17")?.id).not.toBe(today!.id);
  });

  it("단어장이 그대로면 후보를 한 바퀴 돌 때까지 겹치지 않는다", () => {
    const seen = new Set<string>();
    const days = Math.min(n5.length, 365);
    for (let i = 0; i < days; i++) seen.add(pickWordOfDay(n5, nextKey("2026-12-16", i))!.id);
    expect(seen.size).toBe(days);
  });

  it("사전 배열 순서 그대로 넘기지 않는다 — 한 달 내내 あ로 시작하는 단어만 나오면 안 된다", () => {
    const firsts = new Set<string>();
    for (let i = 0; i < 30; i++) firsts.add(pickWordOfDay(n5, nextKey("2026-12-16", i))!.reading[0]);
    expect(firsts.size).toBeGreaterThan(5);
  });

  it("이미 아는 단어는 건너뛴다", () => {
    const today = pickWordOfDay(n5, "2026-12-16")!;
    const next = pickWordOfDay(n5, "2026-12-16", new Set([today.id]));
    expect(next?.id).not.toBe(today.id);
  });

  it("다 아는 단어뿐이면 아는 단어라도 낸다", () => {
    const all = new Set(n5.map((w) => w.id));
    expect(pickWordOfDay(n5, "2026-12-16", all)).not.toBeNull();
  });

  it("후보가 없거나 날짜가 틀리면 null", () => {
    expect(pickWordOfDay([], "2026-12-16")).toBeNull();
    expect(pickWordOfDay(n5, "nope")).toBeNull();
  });
});

describe("knownWordIds", () => {
  it("오늘 담은 단어는 아직 아는 단어가 아니다 — 담자마자 오늘의 단어가 바뀌면 안 된다", () => {
    const today = "2026-12-16";
    const word = pickWordOfDay(n5Words(), today)!;
    const addedToday = new Date(2026, 11, 16, 9, 30).getTime();
    const known = knownWordIds([{ wordId: word.id, addedAt: addedToday }], today);
    expect(known.has(word.id)).toBe(false);
    expect(pickWordOfDay(n5Words(), today, known)?.id).toBe(word.id);
  });

  it("어제까지 담은 단어는 아는 단어다(자정 직전 포함)", () => {
    const known = knownWordIds(
      [
        { wordId: "a", addedAt: new Date(2026, 11, 15, 23, 59).getTime() },
        { wordId: "b", addedAt: new Date(2026, 11, 16, 0, 0).getTime() },
      ],
      "2026-12-16"
    );
    expect([...known]).toEqual(["a"]);
  });
});

function n5Words() {
  return wordOfDayCandidates(pool, "N5");
}
