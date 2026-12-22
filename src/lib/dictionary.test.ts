import { describe, expect, it } from "vitest";
import { dictionary, findWordsContainingKanji, katakanaToHiragana, koreanTokens, levelLabel, scoreKorean, searchDictionary } from "./dictionary";

/**
 * 한글 검색은 "조용히 나빠지는" 기능이다 — 결과가 0건이 되는 게 아니라 **순서만 엉망이 되어서**,
 * 화면에는 뭔가 나오지만 정작 찾던 단어가 안 보인다. 실제로 그랬다: "물"로 검색했더니
 * `水`는 안 보이고 "물러나다"·"결합물"·"물체"처럼 음절만 겹친 단어가 먼저 나왔다.
 * 그래서 점수 계산과 대표 결과를 여기에 고정해둔다.
 */
describe("findWordsContainingKanji", () => {
  it("흔한 단어 중 쉬운 급수부터 — 水가 洪水(N1)로 시작했다", () => {
    expect(findWordsContainingKanji("水").slice(0, 2).map((w) => w.word)).toEqual(["水", "水曜日"]);
    expect(findWordsContainingKanji("食")[0].jlptLevel).toBe("N5");
  });

  it("자르지 않고 전부 돌려준다(더보기)", () => {
    const words = findWordsContainingKanji("人");
    expect(words.length).toBe(dictionary.filter((w) => w.word.includes("人")).length);
  });
});

describe("koreanTokens", () => {
  it("쉼표·세미콜론으로 자른다", () => {
    expect(koreanTokens(["먹다, 섭취하다"])).toEqual(["먹다", "섭취하다"]);
    expect(koreanTokens(["학교; 학원"])).toEqual(["학교", "학원"]);
  });

  it("앞에 붙은 괄호 설명을 뗀 형태도 후보로 둔다", () => {
    // "(마시는) 물"이 "물"로 검색되지 않으면 水를 영영 못 찾는다.
    expect(koreanTokens(["(마시는) 물"])).toContain("물");
    expect(koreanTokens(["(겸양어) 먹다"])).toContain("먹다");
  });

  it("괄호가 중간에 있으면 건드리지 않는다", () => {
    expect(koreanTokens(["학생(특히 중고등학교의)"])).toEqual(["학생(특히 중고등학교의)"]);
  });
});

describe("scoreKorean", () => {
  it("맨 앞 뜻이 일치하면 가장 높다", () => {
    expect(scoreKorean(["먹다", "섭취하다"], "먹다")).toBeGreaterThan(
      scoreKorean(["마시다", "먹다"], "먹다")
    );
  });

  it("음절만 겹치는 경우는 정확히 맞는 것보다 낮다", () => {
    expect(scoreKorean(["물러나다"], "물")).toBeLessThan(scoreKorean(["(마시는) 물"], "물"));
  });

  it("한국어 뜻이 없으면 0", () => {
    expect(scoreKorean(undefined, "물")).toBe(0);
  });
});

describe("searchDictionary (한글)", () => {
  const first = (q: string) => searchDictionary(q, 5)[0]?.word;

  it("기본적인 한국어 단어로 일본어를 찾는다", () => {
    expect(first("물")).toBe("水");
    expect(first("먹다")).toBe("食べる");
    expect(first("학교")).toBe("学校");
    expect(first("공부")).toBe("勉強");
    expect(first("책")).toBe("本");
  });

  it("기존 검색(한자·가나·영어)은 그대로 동작한다", () => {
    expect(first("食べる")).toBe("食べる");
    expect(first("たべる")).toBe("食べる");
    expect(searchDictionary("water", 5).length).toBeGreaterThan(0);
  });

  it("한국어 뜻이 없는 단어도 검색 결과에서 빠지지 않는다", () => {
    // 한국어 뜻은 절반가량에만 있다 — 없다고 결과에서 사라지면 사전이 반쪽이 된다.
    const results = searchDictionary("たべ", 8);
    expect(results.length).toBeGreaterThan(0);
  });
});

/**
 * 사전은 원래 JLPT 급수 단어(8,405개)만 실었는데, 「しょっぱい」가 없고 「タテモノ」로 치면 建物가
 * 0건이라는 보고를 받았다. 급수 없는 흔한 단어를 더하고 검색에서 가나끼리 맞춰 비교하게 했다.
 */
describe("searchDictionary (가나·급수 외 단어)", () => {
  const top = (q: string) => searchDictionary(q, 5).map((e) => e.word);

  it("가타카나로 쳐도 히라가나 읽기를 찾는다", () => {
    expect(top("タテモノ")[0]).toBe("建物");
    expect(top("たてもの")[0]).toBe("建物");
  });

  it("가타카나 단어는 히라가나로 쳐도 찾는다", () => {
    expect(top("てーぶる")).toContain("テーブル");
  });

  it("영어 뜻 검색은 로마자를 가나로 바꾸지 않는다", () => {
    expect(top("salty")).toContain("塩辛い");
  });

  it("급수 목록에 없는 일상어도 실려 있다", () => {
    const [salty] = searchDictionary("しょっぱい", 1);
    expect(salty?.word).toBe("塩っぱい");
    expect(salty?.jlptLevel).toBeNull();
    expect(levelLabel(salty!.jlptLevel)).toBe("급수 외");
  });

  it("같은 점수라면 급수 단어가 급수 외 단어보다 먼저다", () => {
    const results = searchDictionary("たべ", 50);
    const firstUnleveled = results.findIndex((e) => !e.jlptLevel);
    const lastLeveled = results.map((e) => Boolean(e.jlptLevel)).lastIndexOf(true);
    if (firstUnleveled >= 0) expect(lastLeveled).toBeLessThan(firstUnleveled);
  });

  it("katakanaToHiragana는 짝이 없는 글자를 그대로 둔다", () => {
    expect(katakanaToHiragana("テーブル")).toBe("てーぶる");
    expect(katakanaToHiragana("abc 建物")).toBe("abc 建物");
  });
});

/**
 * 생성된 사전(dictionary.json)의 급수·한국어 뜻. 규칙은 scripts/data/dictionaryRules.mjs(+ 그 테스트)에 있고,
 * 여기서는 다시 빌드한 결과가 그 규칙대로 나왔는지 대표 단어로 본다 — 옛 스크립트로 다시 만들거나 원본이
 * 바뀌어도 콘솔은 조용하고, 段々이 N1·「계단, 층계」로 돌아간다(사용자 보고로 찾았다).
 */
describe("사전 데이터 — 급수·한국어 뜻", () => {
  const find = (word: string, reading?: string) =>
    dictionary.find((e) => e.word === word && (reading === undefined || e.reading === reading));

  it("段々(だんだん)은 N5이고 첫 뜻이 「점점」이다", () => {
    const e = find("段々");
    expect(e?.jlptLevel).toBe("N5");
    expect(e?.koreanMeaning?.[0]).toBe("점점");
  });

  it("산인 사투리 だんだん(고맙다)은 급수가 없고 감탄사 뜻만 있다", () => {
    const e = dictionary.find((x) => x.word === "だんだん" && x.pos.includes("int"));
    expect(e?.jlptLevel).toBeNull();
    expect(e?.koreanMeaning).toHaveLength(1);
    expect(e?.koreanMeaning?.[0]).toContain("산인");
  });

  it("보통 가나로 쓰는 기초 단어가 N1로 나오지 않는다", () => {
    for (const [word, reading] of [
      ["貴方", "あなた"],
      ["沢山", "たくさん"],
      ["美味しい", "おいしい"],
      ["何時も", "いつも"],
      ["一寸", "ちょっと"],
    ]) {
      expect(find(word, reading)?.jlptLevel, word).toBe("N5");
    }
  });

  it("가나 동음이의어 때문에 받은 급수가 없다 — 堂·動이 「どう」로 N5였다", () => {
    expect(find("堂", "どう")?.jlptLevel).toBeNull();
    expect(find("動", "どう")?.jlptLevel).toBeNull();
  });

  it("동음이의어의 뜻이 붙지 않는다 — 掬う에 「구하다」, 側에 「메밀국수」", () => {
    expect(find("掬う")?.koreanMeaning ?? []).not.toContain("구하다");
    expect(find("側", "そば")?.koreanMeaning ?? []).not.toContain("메밀국수");
  });

  it("조사의 첫 뜻은 조사 뜻이다 — は의 첫 뜻이 「가나 중에서 は행의 1번째 문자」였다", () => {
    expect(find("は")?.koreanMeaning?.[0]).toContain("~은(는)");
  });

  it("글자·한자음 설명이 뜻으로 남아 있지 않다 — 様의 뜻에 「음독의 하나」, 相에 「어소의 하나」가 있었다", () => {
    const junk = /^(어간|어소|음독|훈독)[의이] 하나$|^다음 단어를 만듦$|상용한자 표[내외] ?음훈|행의 .*(문자|글자)$/;
    const bad = dictionary.filter((e) => e.koreanMeaning?.some((g) => junk.test(g))).map((e) => e.word);
    expect(bad).toEqual([]);
  });
});

/**
 * 원본(위키낱말사전)이 대표 뜻을 빠뜨렸거나 같은 한자의 다른 단어 뜻을 가진 기초 단어 — 손으로 바로잡은 목록은
 * scripts/data/koreanMeaningFixes.mjs, 목록 전체가 빠짐없이 적용됐는지는 dictionaryRules.test.ts가 본다.
 * 여기는 사용자가 실제로 본 화면 그대로다.
 */
describe("사전 데이터 — 손으로 바로잡은 대표 뜻", () => {
  const first = (word: string, reading: string) =>
    dictionary.find((e) => e.word === word && e.reading === reading)?.koreanMeaning?.[0];
  const all = (word: string, reading: string) =>
    dictionary.find((e) => e.word === word && e.reading === reading)?.koreanMeaning ?? [];

  it("でも의 대표 뜻은 「하지만」이다 — 조사 뜻 「~라도」만 떠 있었다(사용자 보고)", () => {
    expect(first("でも", "でも")).toBe("하지만, 그래도");
    expect(all("でも", "でも")).toContain("~라도");
  });

  it("する·できる의 대표 뜻이 「되다」「생기다」가 아니다", () => {
    expect(first("為る", "する")).toBe("하다");
    expect(all("為る", "する").join()).not.toContain("되다");
    expect(first("出来る", "できる")).toBe("할 수 있다");
  });

  it("だめ의 대표 뜻이 바둑 용어가 아니다", () => {
    expect(first("駄目", "だめ")).not.toContain("바둑");
  });

  it("같은 한자의 다른 단어 뜻이 붙지 않는다 — メートル(米)가 「쌀」, さっき(先)가 「목적지」, いつ(何時)가 「몇 시」였다", () => {
    expect(all("米", "メートル")).toEqual(["미터"]);
    expect(all("先", "さっき")).toEqual(["아까"]);
    expect(all("何時", "いつ")).toEqual(["언제"]);
    expect(all("辛い", "つらい")).not.toContain("맵다");
  });

  it("N3까지 같은 한자의 다른 단어 뜻이 대표로 뜨지 않는다 — 訳(やく)이 「이유」, 金(かね)이 「금」, 空(から)이 「하늘」이었다", () => {
    expect(first("訳", "やく")).toBe("번역");
    expect(first("金", "かね")).toBe("돈");
    expect(first("空", "から")).not.toBe("하늘");
    expect(first("額", "ひたい")).toBe("이마");
    expect(first("君", "くん")).toContain("군");
    expect(all("君", "きみ").join()).not.toContain("이름 밑에");
    expect(all("人", "ひと").join()).not.toContain("직업");
    expect(all("中", "なか")).not.toContain("중국의 줄인 말");
  });

  it("N2·N1도 같은 한자의 다른 단어 뜻이 대표로 뜨지 않는다 — 万(ばん)이 「만(10,000)」, 丈夫(じょうふ)가 「건강함」이었다", () => {
    expect(first("万", "ばん")).toBe("완전히, 전적으로");
    expect(all("丈夫", "じょうふ").join()).not.toContain("건강");
    expect(all("象", "しょう")).not.toContain("코끼리");
    expect(all("盛る", "もる").join()).not.toContain("번창");
    expect(first("止まる", "とどまる")).toBe("체류하다, 머물다");
    expect(all("的", "まと")).toEqual(["목표, 대상"]);
  });

  it("같은 표기의 다른 항목끼리 뜻이 섞이지 않는다 — コート(coat)에 「(스포츠) 코트」가 있었다", () => {
    const coats = dictionary.filter((e) => e.word === "コート" && e.reading === "コート");
    const coat = coats.find((e) => e.senses[0].glosses[0] === "coat");
    const court = coats.find((e) => e.senses[0].glosses[0].startsWith("court"));
    expect(coat?.koreanMeaning).toEqual(["외투, 코트"]);
    expect(court?.koreanMeaning).toEqual(["(스포츠) 코트"]);
  });

  it("검색에서도 대표 뜻으로 찾힌다 — 「하지만」에 でも가 나온다", () => {
    const words = searchDictionary("하지만", 10).map((e) => e.word);
    expect(words).toContain("でも");
  });
});
