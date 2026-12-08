import { describe, expect, it } from "vitest";
import kanjiData from "../data/kanji.json";
import koMeanings from "../data/kanji-ko-meanings.json";
import { searchKanji, KANJI_SEARCH_LIMIT, type KoreanKanjiMeanings } from "./kanjiSearch";
import type { KanjiEntry } from "../types/kanji";

const list = kanjiData as KanjiEntry[];
const meanings = koMeanings as KoreanKanjiMeanings;
const search = (q: string) => searchKanji(q, list, meanings).map((k) => k.kanji);
const first = (q: string) => search(q)[0];

describe("searchKanji", () => {
  it("빈 검색어는 아무것도 안 낸다", () => {
    expect(search("")).toEqual([]);
    expect(search("   ")).toEqual([]);
  });

  it("한자를 치면 그 글자들을 순서대로", () => {
    expect(search("国")).toEqual(["国"]);
    expect(search("国語国")).toEqual(["国", "語"]);
    expect(search("食べる")).toEqual(["食"]);
  });

  it("음독 — 가타카나·히라가나·로마자 어느 것으로도", () => {
    expect(search("コク")).toContain("国");
    expect(search("こく")).toContain("国");
    expect(search("koku")).toContain("国");
    // 같은 소리면 쉬운 급수·흔한 글자가 먼저.
    expect(first("コク")).toBe("国");
  });

  it("훈독 — 오쿠리가나 앞(어간)으로도, 통째로도", () => {
    expect(first("くに")).toBe("国");
    expect(search("たべる")).toContain("食");
    expect(search("た")).toContain("食"); // た.べる의 어간
    // 「-び」의 하이픈은 떼고 비교한다.
    expect(search("び")).toContain("日");
  });

  it("한 글자 가나는 앞부분 일치를 하지 않는다", () => {
    // 「く」로 국(くに)이 걸리면 결과가 수백 자가 된다.
    expect(search("く")).not.toContain("国");
  });

  it("한국 한자음이 한국어 뜻보다 먼저", () => {
    expect(search("국")).toContain("国");
    expect(first("국")).toBe("国");
  });

  it("한국어 뜻", () => {
    expect(first("나라")).toBe("国");
    // 「물」은 物의 한자음이기도 하다 — 한자음(物)이 먼저, 뜻(水)이 바로 뒤.
    expect(search("물").slice(0, 2)).toEqual(["物", "水"]);
    expect(search("먹다")).toContain("食");
    expect(first("사람")).toBe("人");
  });

  it("영어 뜻 — 낱말 경계로", () => {
    expect(first("country")).toBe("国");
    expect(search("water")).toContain("水");
    // "an"이 Japan에 걸리면 안 된다(日의 뜻에 Japan이 있다).
    expect(search("an")).not.toContain("日");
  });

  it("번호는 사용 빈도 순위(KANJIDIC2)", () => {
    const kuni = list.find((k) => k.kanji === "国")!;
    expect(search(String(kuni.frequency))).toEqual(["国"]);
    expect(search(`#${kuni.frequency}`)).toEqual(["国"]);
    expect(search(`${kuni.frequency}위`)).toEqual(["国"]);
    // 전각 숫자도.
    expect(search("２８５")).toEqual(search("285"));
    expect(search("9999")).toEqual([]);
  });

  it("「8획」은 획수", () => {
    const result = searchKanji("8획", list, meanings);
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((k) => k.strokeCount === 8)).toBe(true);
    expect(result.map((k) => k.kanji)).toContain("国");
  });

  it("결과에는 상한이 있다", () => {
    expect(search("ショウ").length).toBeLessThanOrEqual(KANJI_SEARCH_LIMIT);
  });

  it("알 수 없는 문자는 0건", () => {
    expect(search("!!")).toEqual([]);
  });
});

describe("searchKanji — 로마자", () => {
  it("영어 낱말이 우연히 가나로 읽혀도 영어 뜻이 먼저(sun → 日, 寸(すん)이 아니라)", () => {
    expect(first("sun")).toBe("日");
  });
});
