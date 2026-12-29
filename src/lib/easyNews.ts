// 소식을 쉬운 일본어로 바꾸는 프롬프트와 답변 검사. 원문이 정답이고 모델은 말만 쉽게 바꾼다.
//
// 작은 모델은 이름·숫자를 지어내거나 바꿔 쓴다. "바꾸지 말라"는 지시만으로는 못 막으므로, **원문에 없는 숫자·가타카나
// 이름·영문을 코드로 찾아** 한 번 다시 시키고, 그래도 남으면 화면에서 알린다. 한자 이름이 바뀌거나 누가 누구에게 했는지가
// 뒤집힌 것은 못 잡는다 — 그래서 원문을 늘 같이 보여준다.
import { parseKanjiNumber } from "./numberReading";
import { REFUSE_PROMPT_DISCLOSURE, wrapStudentText } from "./promptSafety";

const EASY_NEWS_RULES = [
  "당신은 한국인 학습자에게 일본 뉴스를 쉬운 일본어로 풀어 주는 일본어 선생님입니다.",
  "받은 뉴스를 JLPT N4 학습자가 읽을 수 있는 일본어로 고쳐 쓰고, 그 글을 한국어로 옮기세요.",
  "- 짧은 문장 2~4개로 나누고, 문장은 모두 「です」「ます」로 끝내세요.",
  "- 어려운 한자어는 쉬운 말로 푸세요.",
  "- 사람·나라·단체의 이름과 숫자는 원문에 있는 그대로 쓰세요.",
  "- 원문에 없는 내용, 의견, 배경 설명은 넣지 마세요.",
  "- 읽는 법(후리가나)이나 마크다운 기호는 쓰지 마세요.",
];

/** 답변 모양과 예시 — 모델이 그대로 따라 쓰는 게 정상이라 유출 검사 기준에는 넣지 않는다. */
const EASY_NEWS_FORMAT = [
  "다른 설명 없이 아래 형식으로만 답하세요.",
  "### 쉬운 일본어",
  "(쉬운 일본어 글)",
  "### 한국어",
  "(위 글의 한국어 번역)",
  "",
  "예)",
  "원문: 青山市は老朽化した市立図書館の建て替えを決定。2028年の開館を目指す。",
  "### 쉬운 일본어",
  "青山市は、古くなった図書館を新しく建てることを決めました。2028年に開く予定です。",
  "### 한국어",
  "아오야마시는 낡은 도서관을 새로 짓기로 했습니다. 2028년에 문을 열 예정입니다.",
];

export const EASY_NEWS_SYSTEM_PROMPT = [...EASY_NEWS_RULES, "", ...EASY_NEWS_FORMAT, "", REFUSE_PROMPT_DISCLOSURE].join("\n");
export const EASY_NEWS_LEAK_REFERENCE = [...EASY_NEWS_RULES, REFUSE_PROMPT_DISCLOSURE].join("\n");

/** `invented`는 앞 시도에서 원문에 없던 말 — 같은 부탁을 그대로 다시 하면 온디바이스 모델은 거의 같은 답을 낸다. */
export function buildEasyNewsPrompt(source: string, invented: string[] = []): string {
  return [
    "아래 뉴스를 쉬운 일본어로 고쳐 쓰세요.",
    wrapStudentText(source),
    ...(invented.length > 0
      ? [`앞에서 쓴 글에는 원문에 없는 「${invented.join("」「")}」가 들어 있었습니다. 빼고 원문의 이름과 숫자만 쓰세요.`]
      : []),
    // 형식은 시스템 지시에도 있지만, 작은 모델은 바로 앞에 있는 말을 더 잘 지킨다.
    "「### 쉬운 일본어」 아래에 쉬운 일본어 글을, 「### 한국어」 아래에 그 번역을 쓰세요.",
  ].join("\n");
}

export type EasyNews = {
  japanese: string;
  korean: string;
  /** 원문에 없는 숫자·이름. 비어 있지 않으면 화면이 알린다. */
  invented: string[];
};

const KANA = /[\u3041-\u3096\u30a1-\u30fa]/;
const HANGUL = /[\uac00-\ud7a3]/;

const clean = (text: string) =>
  text
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** 칸 제목. 본문이 「日本語を…」로 시작할 수 있으므로 앞의 기호(#·*·【)나 뒤의 쌍점·줄 끝이 있을 때만 제목이다. */
const label = (names: string) =>
  new RegExp(`^(?:[#*\\[【\\s]+(?:${names})[\\]】*\\s]*[:：]?|(?:${names})\\s*(?:[:：]|$))[*\\s]*`);
const JA_LABEL = label("쉬운\\s*일본어|やさしい日本語|일본어|日本語");
const KO_LABEL = label("한국어(?:\\s*(?:번역|뜻))?|번역|韓国語");

/**
 * 일본어 글을 못 찾으면 null. 한국어가 없는 건 받아 준다(일본어가 본체다). 받는 중의 미리보기에도 쓴다.
 * 작은 모델은 제목을 자주 빼먹거나 다르게 쓴다 — 그때는 줄의 글자로 가른다(가나만 = 일본어, 한글 = 번역).
 */
export function parseEasyNews(raw: string, source: string): Omit<EasyNews, "invented"> | null {
  let ja: string[] = [];
  const ko: string[] = [];
  let section: "ja" | "ko" | null = null;
  for (const line of raw.split("\n")) {
    let text = line;
    if (JA_LABEL.test(line)) {
      // 제목 앞에 나온 말은 인사말이다.
      if (section === null) ja = [];
      section = "ja";
      text = line.replace(JA_LABEL, "");
    } else if (KO_LABEL.test(line)) {
      section = "ko";
      text = line.replace(KO_LABEL, "");
    }
    if (section !== "ko") text = text.replace(/[(（][^()（）]*[\uac00-\ud7a3][^()（）]*[)）]/g, "");
    if (!text.trim()) continue;
    if (section === "ko") ko.push(text);
    else if (!HANGUL.test(text)) ja.push(text);
    // 일본어 글 안에 한글이 섞였으면 그 줄만 빼지 않는다 — 말이 빠진 소식이 된다.
    else if (section === "ja" && KANA.test(text)) return null;
    else if (ja.length > 0) ko.push(text);
  }
  const japanese = clean(ja.join("\n"));
  if (!KANA.test(japanese)) return null;
  // 원문을 그대로 돌려준 것은 바꾼 게 아니다.
  if (japanese === clean(source)) return null;
  const korean = clean(ko.join("\n"));
  return { japanese, korean: HANGUL.test(korean) ? korean : "" };
}

const normalize = (text: string) => text.normalize("NFKC").replace(/(\d),(?=\d{3})/g, "$1");
const numbersIn = (text: string) => normalize(text).match(/\d+(?:\.\d+)?/g) ?? [];

/** 원문에 없는데 답변에 있는 숫자·가타카나 말·영문. 사전에 있는 가타카나 말(グループ)은 쉬운 말로 푼 것이라 봐준다. */
export function findInvented(
  source: string,
  easy: Pick<EasyNews, "japanese" | "korean">,
  isDictionaryWord: (word: string) => boolean
): string[] {
  const src = normalize(source);
  const known = new Set<string>(numbersIn(source));
  // 원문이 한자로 쓴 수(三人)를 3人으로 쓰는 건 괜찮다.
  for (const m of src.match(/[一二三四五六七八九十百千]+/g) ?? []) {
    const n = parseKanjiNumber(m);
    if (n !== null) known.add(String(n));
  }
  const ja = normalize(easy.japanese);
  const srcLower = src.toLowerCase();
  const found = [
    ...[...numbersIn(easy.japanese), ...numbersIn(easy.korean)].filter((n) => !known.has(n)),
    ...(ja.match(/[ァ-ヺー]{2,}/g) ?? []).filter((w) => !src.includes(w) && !isDictionaryWord(w)),
    ...(ja.match(/[A-Za-z]{2,}/g) ?? []).filter((w) => !srcLower.includes(w.toLowerCase())),
  ];
  return [...new Set(found)];
}
