// 설정(`/settings`)에서 고르는 값과, 그 값을 화면에 입히는 데 필요한 계산. 전부 순수 함수다.
//
// **고르는 건 프리셋 id뿐이다** — 색 hex나 글꼴 이름을 저장하지 않는다. 저장값은 백업 파일로도
// 돌아오는 "믿을 수 없는 값"이라, 아무 문자열이나 CSS 변수·Google Fonts 주소에 넣으면 안 된다.
// 모르는 id는 기본값으로 읽는다(`sanitizeSettings`).

export type PrimaryColorId = "lime" | "teal" | "ocean" | "violet" | "pink" | "cocoa";
export type KoreanFontId = "jua" | "gowun-dodum" | "do-hyeon" | "nanum-gothic" | "ibm-plex-kr" | "gaegu";
export type JapaneseFontId =
  | "kosugi-maru"
  | "m-plus-rounded"
  | "zen-maru"
  | "noto-sans-jp"
  | "klee-one"
  | "noto-serif-jp";

export type PrimaryColorPreset = {
  id: PrimaryColorId;
  label: string;
  /** 버튼·강조색(`--color-primary`). 밝게/어둡게 모드 모두 같은 값이다(브랜드색은 뒤집지 않는다). */
  color: string;
  /** 눌리는 버튼의 아래 그림자(`--color-primary-dark`). */
  dark: string;
};

/**
 * 고를 수 있는 강조색. **info(#1cb0f6 하늘)·accent(#ff9600 주황)·danger(#ff4b4b 빨강)·warning(노랑)과
 * 겹치지 않게** 골랐다 — 강조색이 안내색과 같으면 "정답 버튼"과 "안내 링크"를 못 가린다.
 * 흰 글자(밝게 모드)와 어두운 글자(어둡게 모드 — `white`가 뒤집힌다) 양쪽에 읽힐 중간 밝기다.
 */
export const PRIMARY_COLORS: PrimaryColorPreset[] = [
  { id: "lime", label: "연두", color: "#58cc02", dark: "#3d9401" },
  { id: "teal", label: "청록", color: "#00b39b", dark: "#00806f" },
  { id: "ocean", label: "바다", color: "#2f7de1", dark: "#1d58a8" },
  { id: "violet", label: "보라", color: "#a560e8", dark: "#7a3fc0" },
  { id: "pink", label: "분홍", color: "#f0559b", dark: "#c03474" },
  { id: "cocoa", label: "코코아", color: "#b5773b", dark: "#875424" },
];

export type FontPreset<Id extends string> = {
  id: Id;
  label: string;
  /** CSS font-family 이름(따옴표 없이). */
  family: string;
  /** Google Fonts css2의 family 파라미터(굵기 포함). */
  googleFamily: string;
  hint?: string;
};

/**
 * **가나·한자 글리프가 없는 글꼴만 넣는다.** 있으면 그 글꼴이 일본어를 가로채서 한자를 한국식 자형(直·骨·角)으로
 * 그린다 — 일본어 학습 앱에서 틀린 글자 모양을 보여주는 셈이다. 2026-12-07에 브라우저에서 글리프를 실제로 그려
 * 재 봤다: Noto Sans KR은 가나·한자 둘 다, Gothic A1·Hi Melody·Gamja Flower는 가나가 있다(그래서 뺐다).
 * 아래 여섯은 한글·라틴만이다. 새로 넣을 땐 같은 방법(그 글꼴 vs 대체 글꼴로 あ·直을 그려 픽셀 비교)으로 확인할 것.
 */
export const KOREAN_FONTS: FontPreset<KoreanFontId>[] = [
  { id: "jua", label: "주아", family: "Jua", googleFamily: "Jua", hint: "기본 · 둥글고 귀여운" },
  { id: "gowun-dodum", label: "고운돋움", family: "Gowun Dodum", googleFamily: "Gowun Dodum", hint: "부드러운" },
  { id: "do-hyeon", label: "도현", family: "Do Hyeon", googleFamily: "Do Hyeon", hint: "굵고 또렷한" },
  { id: "nanum-gothic", label: "나눔고딕", family: "Nanum Gothic", googleFamily: "Nanum Gothic:wght@400;700", hint: "단정한" },
  { id: "ibm-plex-kr", label: "IBM Plex", family: "IBM Plex Sans KR", googleFamily: "IBM Plex Sans KR:wght@400;700", hint: "깔끔한" },
  { id: "gaegu", label: "개구", family: "Gaegu", googleFamily: "Gaegu:wght@400;700", hint: "손글씨" },
];

export const JAPANESE_FONTS: FontPreset<JapaneseFontId>[] = [
  { id: "kosugi-maru", label: "Kosugi Maru", family: "Kosugi Maru", googleFamily: "Kosugi Maru", hint: "기본 · 둥근" },
  { id: "m-plus-rounded", label: "M PLUS Rounded", family: "M PLUS Rounded 1c", googleFamily: "M PLUS Rounded 1c:wght@400;700", hint: "둥근" },
  { id: "zen-maru", label: "Zen Maru Gothic", family: "Zen Maru Gothic", googleFamily: "Zen Maru Gothic:wght@400;700", hint: "부드러운" },
  { id: "noto-sans-jp", label: "Noto Sans JP", family: "Noto Sans JP", googleFamily: "Noto Sans JP:wght@400;700", hint: "깔끔한 고딕" },
  // 교과서체 — 손으로 쓴 획 모양(はね·とめ)이 보여서 한자를 따라 쓰는 학습자에게 맞다.
  { id: "klee-one", label: "Klee One", family: "Klee One", googleFamily: "Klee One:wght@400;600", hint: "교과서체" },
  { id: "noto-serif-jp", label: "Noto Serif JP", family: "Noto Serif JP", googleFamily: "Noto Serif JP:wght@400;700", hint: "명조" },
];

/** 외운 단어로 칠 복습 간격(일). */
export const MATURE_DAY_OPTIONS = [14, 21, 30, 60] as const;
/** 외운 뒤 졸업까지 연달아 알아야 하는 복습 횟수. 0은 "졸업 안 함". */
export const GRADUATION_OPTIONS = [0, 1, 2, 3, 5] as const;

export type AppSettings = {
  primaryColor: PrimaryColorId;
  koreanFont: KoreanFontId;
  japaneseFont: JapaneseFontId;
  matureDays: number;
  graduationReviews: number;
};

export const DEFAULT_SETTINGS: AppSettings = {
  primaryColor: "lime",
  koreanFont: "jua",
  japaneseFont: "kosugi-maru",
  matureDays: 21,
  graduationReviews: 2,
};

function pickId<T extends { id: string }>(list: T[], value: unknown, fallback: T["id"]): T["id"] {
  return list.some((p) => p.id === value) ? (value as T["id"]) : fallback;
}

function pickNumber(options: readonly number[], value: unknown, fallback: number): number {
  return typeof value === "number" && options.includes(value) ? value : fallback;
}

/** 저장값(백업 파일 포함)을 믿지 않는다 — 모르는 값은 기본값으로. 목록 밖 숫자도 받지 않는다. */
export function sanitizeSettings(raw: unknown): AppSettings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    primaryColor: pickId(PRIMARY_COLORS, r.primaryColor, DEFAULT_SETTINGS.primaryColor),
    koreanFont: pickId(KOREAN_FONTS, r.koreanFont, DEFAULT_SETTINGS.koreanFont),
    japaneseFont: pickId(JAPANESE_FONTS, r.japaneseFont, DEFAULT_SETTINGS.japaneseFont),
    matureDays: pickNumber(MATURE_DAY_OPTIONS, r.matureDays, DEFAULT_SETTINGS.matureDays),
    graduationReviews: pickNumber(GRADUATION_OPTIONS, r.graduationReviews, DEFAULT_SETTINGS.graduationReviews),
  };
}

/** 화면에 입힐 값 — CSS 변수와 글꼴 주소. index.html의 첫 페인트 스크립트가 이 모양 그대로 읽는다. */
export type AppLook = {
  primary: string;
  primaryDark: string;
  koFamily: string;
  jaFamily: string;
  /** 기본 글꼴만 쓰면 null(index.html이 이미 Jua·Kosugi Maru를 부른다). */
  fontHref: string | null;
};

export const LOOK_STORAGE_KEY = "app-look";

export function resolveLook(settings: AppSettings): AppLook {
  const color = PRIMARY_COLORS.find((p) => p.id === settings.primaryColor) ?? PRIMARY_COLORS[0];
  const ko = KOREAN_FONTS.find((f) => f.id === settings.koreanFont) ?? KOREAN_FONTS[0];
  const ja = JAPANESE_FONTS.find((f) => f.id === settings.japaneseFont) ?? JAPANESE_FONTS[0];
  const extra: FontPreset<string>[] = [];
  if (ko.id !== KOREAN_FONTS[0].id) extra.push(ko);
  if (ja.id !== JAPANESE_FONTS[0].id) extra.push(ja);
  return {
    primary: color.color,
    primaryDark: color.dark,
    koFamily: ko.family,
    jaFamily: ja.family,
    fontHref: extra.length > 0 ? googleFontsHref(extra.map((f) => f.googleFamily)) : null,
  };
}

export function googleFontsHref(families: string[]): string {
  const params = families.map((f) => `family=${f.replace(/ /g, "+")}`).join("&");
  return `https://fonts.googleapis.com/css2?${params}&display=swap`;
}

/** 설정 화면의 미리보기 한 칸용 — 그 글꼴 하나만 부르는 주소. */
export function previewFontHref(preset: FontPreset<string>): string {
  return googleFontsHref([preset.googleFamily]);
}
