import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  GRADUATION_OPTIONS,
  JAPANESE_FONTS,
  KOREAN_FONTS,
  MATURE_DAY_OPTIONS,
  PRIMARY_COLORS,
  resolveLook,
  sanitizeSettings,
} from "./appSettings";

// 설정값은 백업 파일로도 돌아온다. 새면 CSS 변수·글꼴 주소에 아무 문자열이 들어가거나, 복습 기준이
// 목록에 없는 숫자(0일·-1번)가 되어 단어가 한꺼번에 졸업해도 화면은 조용하다.

describe("sanitizeSettings", () => {
  it("모양이 틀리면 기본값", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings("lime")).toEqual(DEFAULT_SETTINGS);
  });

  it("모르는 id·목록 밖 숫자는 그 칸만 기본값으로", () => {
    const s = sanitizeSettings({
      primaryColor: "red; background:url(x)",
      koreanFont: "Comic Sans",
      japaneseFont: "klee-one",
      matureDays: 0,
      graduationReviews: 3,
    });
    expect(s).toEqual({
      ...DEFAULT_SETTINGS,
      japaneseFont: "klee-one",
      graduationReviews: 3,
    });
  });

  it("숫자 문자열은 받지 않는다", () => {
    expect(sanitizeSettings({ matureDays: "30" }).matureDays).toBe(DEFAULT_SETTINGS.matureDays);
  });

  it("기본값은 각 목록 안에 있다", () => {
    expect(MATURE_DAY_OPTIONS).toContain(DEFAULT_SETTINGS.matureDays);
    expect(GRADUATION_OPTIONS).toContain(DEFAULT_SETTINGS.graduationReviews);
  });
});

describe("resolveLook", () => {
  it("기본 설정은 원래 색·글꼴이고 따로 받을 글꼴이 없다", () => {
    expect(resolveLook(DEFAULT_SETTINGS)).toEqual({
      primary: "#58cc02",
      primaryDark: "#3d9401",
      koFamily: "Jua",
      jaFamily: "Kosugi Maru",
      fontHref: null,
    });
  });

  it("바꾼 글꼴만 받는다", () => {
    const onlyJa = resolveLook({ ...DEFAULT_SETTINGS, japaneseFont: "klee-one" });
    expect(onlyJa.fontHref).toBe("https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&display=swap");
    const both = resolveLook({ ...DEFAULT_SETTINGS, koreanFont: "gaegu", japaneseFont: "noto-sans-jp" });
    expect(both.fontHref).toContain("family=Gaegu:wght@400;700&family=Noto+Sans+JP:wght@400;700");
    const onlyKo = resolveLook({ ...DEFAULT_SETTINGS, koreanFont: "do-hyeon" });
    expect(onlyKo.fontHref).toContain("family=Do+Hyeon&display");
    expect(onlyKo.fontHref).not.toContain("Kosugi");
  });

  it("프리셋은 여섯씩이고 색은 hex다", () => {
    expect(PRIMARY_COLORS).toHaveLength(6);
    expect(KOREAN_FONTS).toHaveLength(6);
    expect(JAPANESE_FONTS).toHaveLength(6);
    for (const c of PRIMARY_COLORS) {
      expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(c.dark).toMatch(/^#[0-9a-f]{6}$/);
    }
    // 안내색과 겹치면 정답 버튼과 안내 링크를 못 가린다.
    const reserved = ["#1cb0f6", "#ffc800", "#ff9600", "#ff4b4b"];
    for (const c of PRIMARY_COLORS) expect(reserved).not.toContain(c.color);
  });
});

describe("한국어 글꼴 프리셋", () => {
  it("가나·한자가 든 글꼴은 넣지 않는다(일본어를 한국식 자형으로 가로챈다)", () => {
    // 2026-12-07 브라우저에서 글리프를 그려 확인한 목록. 새로 걸리는 글꼴을 찾으면 여기에 더할 것.
    const hasJapaneseGlyphs = ["Noto Sans KR", "Gothic A1", "Hi Melody", "Gamja Flower", "Noto Serif KR"];
    for (const f of KOREAN_FONTS) expect(hasJapaneseGlyphs).not.toContain(f.family);
  });
});
