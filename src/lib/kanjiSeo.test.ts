import { describe, expect, it } from "vitest";
import kanjiData from "../data/kanji.json";
import kanjiHun from "../data/kanji-hun.json";
import {
  SEO_LEVELS,
  hunText,
  kanjiPageDescription,
  kanjiPagePath,
  kanjiPageTitle,
  levelFromHubSlug,
  levelHubPath,
  levelHubSlug,
  plainKunyomi,
  type SeoKanji,
} from "./kanjiSeo";

const hun = kanjiHun as unknown as Record<string, SeoKanji["koreanMeaning"]>;
const kanji = (kanjiData as SeoKanji[]).map((k) => (hun[k.kanji] ? { ...k, koreanMeaning: hun[k.kanji] } : k));
const byChar = new Map(kanji.map((k) => [k.kanji, k]));
const get = (c: string) => byChar.get(c)!;

describe("주소", () => {
  it("한자는 인코딩한 주소 — sitemap의 <loc>은 ASCII여야 한다", () => {
    expect(kanjiPagePath("水")).toBe("/kanji/%E6%B0%B4");
    for (const k of kanji) expect(kanjiPagePath(k.kanji)).toMatch(/^\/kanji\/[A-Za-z0-9%]+$/);
  });

  it("급수 목록 주소는 되읽힌다", () => {
    for (const level of SEO_LEVELS) {
      expect(levelFromHubSlug(levelHubSlug(level))).toBe(level);
      expect(levelHubPath(level)).toBe(`/kanji/${levelHubSlug(level)}`);
    }
  });

  it("같은 자리(`/kanji/:slug`)의 한자는 급수 목록으로 읽히지 않는다", () => {
    for (const k of kanji) expect(levelFromHubSlug(k.kanji)).toBeNull();
    expect(levelFromHubSlug("n5")).toBeNull();
    expect(levelFromHubSlug("jlpt-n6")).toBeNull();
    expect(levelFromHubSlug("jlpt-n5x")).toBeNull();
  });
});

describe("글", () => {
  it("훈독의 오쿠리가나 점·접사 하이픈을 문장용으로 바꾼다", () => {
    expect(plainKunyomi("た.べる")).toBe("た(べる)");
    expect(plainKunyomi("-び")).toBe("び");
    expect(plainKunyomi("あ-")).toBe("あ");
    expect(plainKunyomi("みず")).toBe("みず");
  });

  it("훈음이 없으면 한국 한자음으로", () => {
    const water = get("水");
    expect(hunText(water)).toBe("물 수");
    expect(hunText({ ...water, koreanMeaning: undefined })).toBe("수");
    expect(hunText(get("行"))).toBe("다닐 행, 항렬 항");
  });

  it("제목에 찾는 말(글자·훈음·한자·음독·훈독·획순·급수)이 다 들어 있고, 2,135자가 서로 다르다", () => {
    const titles = new Set<string>();
    for (const k of kanji) {
      const title = kanjiPageTitle(k);
      expect(title.startsWith(k.kanji)).toBe(true);
      expect(title).toContain(hunText(k));
      for (const word of ["한자", "음독", "훈독", "획순", `JLPT ${k.jlptLevel}`]) expect(title).toContain(word);
      titles.add(title);
    }
    expect(titles.size).toBe(kanji.length);
  });

  it("설명에 음독·훈독·획수와 예시 단어가 들어간다", () => {
    const text = kanjiPageDescription(get("食"), [{ word: "食べる", reading: "たべる", meaning: "먹다" }]);
    expect(text).toContain("食(먹을 식");
    expect(text).toContain("음독 ショク");
    expect(text).toContain("た(べる)");
    expect(text).toContain("9획");
    expect(text).toContain("食べる(たべる · 먹다)");
  });

  it("설명은 모든 한자에서 너무 길지 않다(검색 결과에서 읽기가 잘리지 않게 읽기를 앞에 둔다)", () => {
    for (const k of kanji) {
      const text = kanjiPageDescription(k, [
        { word: "単語単語", reading: "たんごたんご", meaning: "단어 뜻" },
        { word: "単語単語", reading: "たんごたんご", meaning: "단어 뜻" },
      ]);
      expect(text.indexOf("음독") === -1 || text.indexOf("음독") < 40).toBe(true);
      expect(text.length).toBeLessThan(260);
    }
  });
});
