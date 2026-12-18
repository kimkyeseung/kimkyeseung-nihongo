import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyKoreanMeaningFixes,
  assignJlptLevels,
  assignKoreanMeanings,
  buildKoreanGlossIndex,
  wikiPosMatches,
  // @ts-expect-error — 빌드 스크립트(.mjs)라 타입 선언이 없다. 이 파일은 vitest만 돌린다.
} from "./dictionaryRules.mjs";
// @ts-expect-error — 위와 같다.
import { KOREAN_MEANING_FIXES } from "./koreanMeaningFixes.mjs";

/**
 * 사전 빌드의 급수·한국어 뜻 규칙. 틀려도 빌드는 조용히 성공하고 화면에는 그럴듯한 값이 뜬다 —
 * 段々(だんだん)이 N1에 「계단, 층계」로만 나왔고, あなた·たくさん이 N1이었다(사용자 보고).
 * 각 사례는 원본 데이터에서 실제로 본 모양 그대로다. 생성된 사전 쪽 확인은 src/lib/dictionary.test.ts.
 */

type Entry = {
  word: string;
  reading: string;
  common?: boolean;
  usuallyKana?: boolean;
  isParticle?: boolean;
  kanjiLevel?: number;
  kanaTag?: { text: string; level: number };
  pos: string[][];
};

const rule = (e: Entry) => ({
  word: e.word,
  reading: e.reading,
  common: e.common ?? true,
  usuallyKana: e.usuallyKana ?? false,
  isParticle: e.isParticle ?? false,
  kanaWritten: /^[぀-ヿー]+$/.test(e.word),
  kanjiLevel: e.kanjiLevel,
  kanaTag: e.kanaTag,
  senses: e.pos.map((pos) => ({ pos })),
});

const wiki = (rows: Array<[string, string, string[]]>) =>
  buildKoreanGlossIndex(
    rows.map(([word, pos, glosses]) => JSON.stringify({ word, pos, senses: glosses.map((g) => ({ glosses: [g] })) }))
  );

describe("assignJlptLevels", () => {
  const 段々 = { word: "段々", reading: "だんだん", usuallyKana: true, kanjiLevel: 1, kanaTag: { text: "だんだん", level: 5 }, pos: [["adv"], ["n"]] };
  const 사투리 = { word: "だんだん", reading: "だんだん", common: false, kanaTag: { text: "だんだん", level: 5 }, pos: [["int"]] };

  it("가나로 쓰는 단어는 가나 표기의 급수를 본다 — 段々이 N1이었다", () => {
    expect(assignJlptLevels([段々, 사투리].map(rule))).toEqual([5, null]);
  });

  it("같은 가나를 가진 흔하지 않은 단어는 급수를 가져가지 않는다 — 산인 사투리 だんだん", () => {
    // 위 결과의 두 번째(null). 흔한 단어가 없으면 그대로 둔다(고를 근거가 없다).
    const えい = { word: "えい", reading: "えい", common: false, kanaTag: { text: "えい", level: 1 }, pos: [["int"]] };
    const 鱝 = { word: "鱝", reading: "えい", common: false, usuallyKana: true, kanaTag: { text: "えい", level: 1 }, pos: [["n"]] };
    expect(assignJlptLevels([えい, 鱝].map(rule))).toEqual([1, 1]);
  });

  it("가나 표기 급수와 한자 표기 급수가 둘 다 있으면 쉬운 쪽 — 煩い N5", () => {
    const 煩い = { word: "煩い", reading: "うるさい", usuallyKana: true, kanjiLevel: 5, kanaTag: { text: "うるさい", level: 3 }, pos: [["adj-i"]] };
    expect(assignJlptLevels([煩い].map(rule))).toEqual([5]);
  });

  it("한자로 쓰는 단어가 가나 표기로만 급수를 받았으면, 그 가나로 실제로 쓰는 단어에 넘긴다 — 堂·動이 「どう」 N5였다", () => {
    const 如何 = { word: "如何", reading: "どう", usuallyKana: true, kanjiLevel: 1, kanaTag: { text: "どう", level: 5 }, pos: [["adv"]] };
    const 堂 = { word: "堂", reading: "どう", kanaTag: { text: "どう", level: 5 }, pos: [["n"]] };
    const 銅 = { word: "銅", reading: "どう", kanjiLevel: 1, kanaTag: { text: "どう", level: 5 }, pos: [["n"]] };
    expect(assignJlptLevels([如何, 堂, 銅].map(rule))).toEqual([5, null, 1]);
  });

  it("가나로 쓰는 한자 단어끼리 겹치면 한자 표기 급수가 쉬운 쪽만 — 側·蕎麦의 そば", () => {
    const 側 = { word: "側", reading: "そば", usuallyKana: true, kanjiLevel: 3, kanaTag: { text: "そば", level: 5 }, pos: [["n"]] };
    const 蕎麦 = { word: "蕎麦", reading: "そば", usuallyKana: true, kanjiLevel: 2, kanaTag: { text: "そば", level: 5 }, pos: [["n"]] };
    expect(assignJlptLevels([側, 蕎麦].map(rule))).toEqual([5, 2]);
  });

  it("그것도 같으면 아무도 안 가져가 한자 표기 급수로 남는다 — 掛かる·罹る", () => {
    const 掛かる = { word: "掛かる", reading: "かかる", usuallyKana: true, kanjiLevel: 3, kanaTag: { text: "かかる", level: 5 }, pos: [["v5r"]] };
    const 罹る = { word: "罹る", reading: "かかる", usuallyKana: true, kanjiLevel: 3, kanaTag: { text: "かかる", level: 5 }, pos: [["v5r"]] };
    expect(assignJlptLevels([掛かる, 罹る].map(rule))).toEqual([3, 3]);
  });

  it("조사는 예전 그대로다 — 급수가 없으면 부르는 쪽이 N5로 본다", () => {
    const こと = { word: "こと", reading: "こと", common: false, isParticle: true, kanaTag: { text: "こと", level: 4 }, pos: [["prt"]] };
    const 事 = { word: "事", reading: "こと", usuallyKana: true, kanjiLevel: 3, kanaTag: { text: "こと", level: 4 }, pos: [["n"]] };
    expect(assignJlptLevels([こと, 事].map(rule))).toEqual([4, 4]);
  });
});

describe("assignKoreanMeanings", () => {
  it("段々은 가나 표제어의 부사 뜻을 받고, JMDict 뜻 순서대로 「점점」이 앞이다", () => {
    const index = wiki([
      ["だんだん", "noun", ["계단, 층계."]],
      ["だんだん", "adv", ["점점."]],
      ["だんだん", "intj", ["(산인 지방) 감사의 기분을 표현하는 말."]],
      ["段々", "noun", ["계단, 층계."]],
    ]);
    const entries = [
      rule({ word: "段々", reading: "だんだん", usuallyKana: true, pos: [["adv", "adv-to"], ["n"]] }),
      rule({ word: "だんだん", reading: "だんだん", common: false, pos: [["int"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)).toEqual([
      ["점점", "계단, 층계"],
      ["(산인 지방) 감사의 기분을 표현하는 말"],
    ]);
  });

  it("uk가 아닌 한자 단어에는 가나 표제어 뜻을 붙이지 않는다 — 下吏(かり)에 「사냥」", () => {
    const index = wiki([["かり", "noun", ["사냥."]]]);
    expect(assignKoreanMeanings([rule({ word: "下吏", reading: "かり", pos: [["n"]] })], index)).toEqual([undefined]);
  });

  it("같은 읽기·같은 품사의 한자 단어가 있으면 uk 단어는 가나 표제어 뜻을 못 받는다 — 掬う에 「구하다」(救う)", () => {
    const index = wiki([["すくう", "verb", ["구하다."]]]);
    const entries = [
      rule({ word: "掬う", reading: "すくう", usuallyKana: true, pos: [["v5u", "vt"]] }),
      rule({ word: "救う", reading: "すくう", pos: [["v5u", "vt"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)).toEqual([undefined, undefined]);
  });

  it("품사 코드가 다르면 막지 않는다 — 双(そう)의 n-suf 때문에 조동사 そう가 뜻을 잃었다", () => {
    const index = wiki([["そう", "suffix", ["~인 모양이다, ~인 것 같다."]]]);
    const entries = [
      rule({ word: "そう", reading: "そう", pos: [["aux", "adj-na"]] }),
      rule({ word: "双", reading: "そう", pos: [["n", "n-suf", "ctr"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)[0]).toEqual(["~인 모양이다, ~인 것 같다"]);
  });

  it("가나로 쓰는 한자 단어 둘이 같은 뜻을 노리면 둘 다 안 가져간다 — 側의 첫 뜻이 「메밀국수」였다", () => {
    const index = wiki([["そば", "noun", ["메밀국수.", "곁. 옆. 근처."]]]);
    const entries = [
      rule({ word: "側", reading: "そば", usuallyKana: true, pos: [["n"]] }),
      rule({ word: "蕎麦", reading: "そば", usuallyKana: true, pos: [["n"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)).toEqual([undefined, undefined]);
  });

  it("다른 항목이 한자 표기로 가진 뜻은 가나 단어도 가져오지 않는다 — ごみ에 五味의 「다섯 가지 맛」", () => {
    const index = wiki([
      ["ごみ", "noun", ["쓰레기.", "다섯 가지 맛."]],
      ["五味", "noun", ["다섯 가지 맛."]],
    ]);
    const entries = [
      rule({ word: "ごみ", reading: "ごみ", pos: [["n"]] }),
      rule({ word: "五味", reading: "ごみ", pos: [["n"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)).toEqual([["쓰레기"], ["다섯 가지 맛"]]);
  });

  it("품사가 안 맞는 뜻은 붙이지 않는다 — 조사 かい에 「회, 횟수」(回)", () => {
    const index = wiki([
      ["かい", "noun", ["회, 횟수."]],
      ["かい", "particle", ["~냐?, 니?"]],
    ]);
    expect(assignKoreanMeanings([rule({ word: "かい", reading: "かい", pos: [["prt"]] })], index)).toEqual([["~냐?, 니?"]]);
  });

  it("가나 단어가 품사 맞는 뜻을 하나도 못 받으면 품사가 달라도 받는다 — 위키는 つつ를 연어로 싣는다", () => {
    const index = wiki([["つつ", "phrase", ["~하면서."]]]);
    expect(assignKoreanMeanings([rule({ word: "つつ", reading: "つつ", pos: [["prt"]] })], index)).toEqual([["~하면서"]]);
  });

  it("그래도 같은 품사의 동음이의어가 있으면 받지 않는다 — 조사 かね에 「금속」(金)", () => {
    const index = wiki([["かね", "noun", ["금속."]]]);
    const entries = [
      rule({ word: "かね", reading: "かね", pos: [["prt"]] }),
      rule({ word: "金", reading: "かね", pos: [["n"]] }),
    ];
    expect(assignKoreanMeanings(entries, index)[0]).toBeUndefined();
  });

  it("한자 표기가 같은 표제어의 뜻은 품사가 안 맞아도 싣되, 맞는 뜻이 앞이다 — 多分 「대개, 아마」", () => {
    const index = wiki([
      ["多分", "noun", ["대부분. 양・정도가 많거나 큼."]],
      ["多分", "adv", ["대개, 아마."]],
    ]);
    expect(assignKoreanMeanings([rule({ word: "多分", reading: "たぶん", pos: [["adv"], ["adj-no", "n"]] })], index)).toEqual([
      ["대개, 아마", "대부분. 양・정도가 많거나 큼"],
    ]);
  });
});

describe("buildKoreanGlossIndex", () => {
  it("글자·한자음 설명은 뜻이 아니다 — 画가 「어간의 하나」, て의 첫 뜻이 「가나 중에서 た행의 4번째 문자」였다", () => {
    const index = wiki([
      ["画", "stem", ["어간의 하나."]],
      ["て", "noun", ["가나 중에서 た행의 4번째 문자."]],
      ["や", "noun", ["오십음도 や행의 첫째 글자"]],
      ["か", "stem", ["상용한자 표내음훈(常用漢字表内音訓)."]],
      ["手", "noun", ["(신체) 손."]],
    ]);
    expect([...index.keys()]).toEqual(["手"]);
  });

  it("「음독의 하나」「어소의 하나」「어간이 하나」도 뜻이 아니다 — 様·相·共에 남아 있었다", () => {
    const index = wiki([
      ["様", "noun", ["모양.", "음독의 하나."]],
      ["相", "unknown", ["어소의 하나."]],
      ["共", "stem", ["어간이 하나."]],
    ]);
    expect([...index.keys()]).toEqual(["様"]);
    expect(index.get("様")[0].glosses).toEqual(["모양"]);
  });
});

type Fix = { id: string; word: string; reading: string; add?: string[]; lead?: string[]; drop?: string[] };

describe("applyKoreanMeaningFixes", () => {
  const entries = [
    { id: "1", word: "でも", reading: "でも" },
    { id: "2", word: "米", reading: "メートル" },
    { id: "3", word: "駄目", reading: "だめ" },
  ];
  const meanings = [["~라도"], ["쌀", "미국", "미터"], ["(바둑의) 공배", "소용 없음", "못 함"]];
  const apply = (fixes: Fix[], max = 4) => applyKoreanMeaningFixes(entries, meanings, fixes, max);

  it("손으로 쓴 뜻(add)이 맨 앞이고 원본 뜻이 뒤따른다 — でも가 「~라도」뿐이었다", () => {
    expect(apply([{ id: "1", word: "でも", reading: "でも", add: ["하지만, 그래도"] }])[0]).toEqual([
      "하지만, 그래도",
      "~라도",
    ]);
  });

  it("drop은 다른 단어의 뜻을 빼고, lead는 원본 뜻을 앞으로 당긴다 — 나머지 순서는 그대로", () => {
    const out = apply([
      { id: "2", word: "米", reading: "メートル", lead: ["미터"], drop: ["쌀", "미국"] },
      { id: "3", word: "駄目", reading: "だめ", lead: ["소용 없음"] },
    ]);
    expect(out[1]).toEqual(["미터"]);
    expect(out[2]).toEqual(["소용 없음", "(바둑의) 공배", "못 함"]);
  });

  it("고침이 없는 항목과 원래 배열은 건드리지 않는다", () => {
    const out = apply([{ id: "1", word: "でも", reading: "でも", add: ["하지만"] }]);
    expect(out[1]).toBe(meanings[1]);
    expect(meanings[0]).toEqual(["~라도"]);
  });

  it("다 빼면 뜻 없음(undefined) — 화면이 영어 뜻으로 돌아간다", () => {
    expect(apply([{ id: "1", word: "でも", reading: "でも", drop: ["~라도"] }])[0]).toBeUndefined();
  });

  it("최대 개수로 자른다(add가 앞이라 원본 뜻이 잘린다)", () => {
    expect(apply([{ id: "2", word: "米", reading: "メートル", add: ["가", "나"] }], 3)[1]).toEqual(["가", "나", "쌀"]);
  });

  it("원본이 바뀌어 고침이 헛돌면 조용히 넘어가지 않고 멈춘다", () => {
    expect(() => apply([{ id: "9", word: "でも", reading: "でも", add: ["x"] }])).toThrow(/없는 id/);
    expect(() => apply([{ id: "1", word: "でも", reading: "だって", add: ["x"] }])).toThrow(/でも\(でも\)/);
    expect(() => apply([{ id: "2", word: "米", reading: "メートル", drop: ["밥"] }])).toThrow(/「밥」/);
    expect(() => apply([{ id: "2", word: "米", reading: "メートル", lead: ["밥"] }])).toThrow(/「밥」/);
    const twice = { id: "1", word: "でも", reading: "でも", add: ["x"] };
    expect(() => apply([twice, twice])).toThrow(/두 번/);
  });
});

/**
 * 손으로 바로잡은 목록(koreanMeaningFixes.mjs) 자체 — 직접 정리한 자료라 모양이 어긋나도 아무도 모른다.
 * 생성된 사전에 실제로 들어갔는지도 여기서 본다(목록만 고치고 사전을 다시 빌드하지 않으면 화면은 그대로다).
 */
describe("KOREAN_MEANING_FIXES", () => {
  const fixes = KOREAN_MEANING_FIXES as Array<Fix & { why: string }>;
  const dictionary: Array<{ id: string; word: string; reading: string; koreanMeaning?: string[] }> = JSON.parse(
    fs.readFileSync(new URL("../../src/data/dictionary.json", import.meta.url), "utf-8")
  );
  const byId = new Map(dictionary.map((e) => [e.id, e]));

  it("고침마다 할 일과 이유가 있고, 손으로 쓴 뜻은 한국어다", () => {
    for (const f of fixes) {
      expect(f.add?.length || f.lead?.length || f.drop?.length, f.word).toBeTruthy();
      expect(f.why.length, f.word).toBeGreaterThan(5);
      for (const g of f.add ?? []) {
        expect(g, f.word).toMatch(/[가-힣]/);
        expect(g, f.word).toBe(g.trim());
      }
    }
  });

  it("손으로 쓴 목록은 작게 둔다 — 앱 전체의 한국어 뜻을 채우는 통로가 아니다", () => {
    // 급수 단어만이다(2026-12-18 사용자 결정 — 처음 N5·N4 29개, N3까지 63개, N2·N1까지 109개). 늘려야 한다면 사용자에게
    // 묻고, 이 숫자와 출처 세 곳(/about·README·scripts/data/README.md)의 개수를 같이 볼 것.
    expect(fixes.length).toBeLessThanOrEqual(120);
  });

  it("급수 외 단어는 짝이 된 급수 단어의 뜻을 빼기만 한다 — 米(べい)·何時(なんじ)", () => {
    const levels = JSON.parse(fs.readFileSync(new URL("../../src/data/dictionary.json", import.meta.url), "utf-8")) as Array<{
      id: string;
      jlptLevel: string | null;
    }>;
    const levelById = new Map(levels.map((e) => [e.id, e.jlptLevel]));
    const offLevel = fixes.filter((f) => !levelById.get(f.id));
    expect(offLevel.filter((f) => f.add?.length || f.lead?.length).map((f) => f.word)).toEqual([]);
  });

  it("생성된 사전에 빠짐없이 들어가 있다 — add·lead가 그 순서로 맨 앞이고 drop은 없다", () => {
    for (const f of fixes) {
      const e = byId.get(f.id);
      expect(e?.word, f.id).toBe(f.word);
      expect(e?.reading, f.id).toBe(f.reading);
      const head = [...(f.add ?? []), ...(f.lead ?? [])];
      expect(e?.koreanMeaning?.slice(0, head.length) ?? [], f.word).toEqual(head);
      for (const g of f.drop ?? []) expect(e?.koreanMeaning ?? [], f.word).not.toContain(g);
    }
  });
});

describe("wikiPosMatches", () => {
  it("동사 활용 종류 코드는 전부 동사다", () => {
    expect(wikiPosMatches("verb", ["v5k-s"])).toBe(true);
    expect(wikiPosMatches("verb", ["v1"])).toBe(true);
  });

  it("조동사 ない(aux-adj)는 위키의 형용사 ない(없다 — 無い)와 맞지 않는다", () => {
    expect(wikiPosMatches("adj", ["aux-adj", "suf"])).toBe(false);
    expect(wikiPosMatches("verb", ["aux-adj", "suf"])).toBe(true);
  });

  it("위키에서 품사를 못 가리는 표제어(어간·한자)는 어디에도 맞지 않는다", () => {
    expect(wikiPosMatches("stem", ["n"])).toBe(false);
    expect(wikiPosMatches("character", ["n"])).toBe(false);
  });
});
