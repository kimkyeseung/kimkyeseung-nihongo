// 소식 원문의 해석·설명. 읽기·뜻·활용은 앱 사전이 찾아 프롬프트에 붙이고(teacherGrounding), 모델은 그걸로 문장을 풀어 준다.
import { findInvented } from "./easyNews";
import { REFUSE_PROMPT_DISCLOSURE, wrapStudentText } from "./promptSafety";

const RULES = [
  "당신은 한국인 학습자에게 일본 뉴스 문장을 풀어 주는 일본어 선생님입니다.",
  "받은 뉴스를 한국어로 옮기고, 읽는 데 필요한 낱말과 문법을 한국어로 설명하세요.",
  "- 인사말 없이 바로 시작하고, 짧고 쉽게 쓰세요.",
  "- 사람·나라·단체의 이름과 숫자는 바꾸지 마세요.",
  "- 뉴스에 없는 사건의 배경이나 의견은 쓰지 마세요.",
  "- 일본어는 반드시 백틱 하나로 감싸고, 읽는 법은 쓰지 마세요.",
];

/** 답변 모양 — 모델이 그대로 따라 쓰는 게 정상이라 유출 검사 기준에는 넣지 않는다. */
const FORMAT = [
  "아래 세 소제목으로만 답하세요.",
  "## 해석",
  "(뉴스 전체의 자연스러운 한국어 번역)",
  "## 핵심 단어",
  "- `낱말`: 이 문장에서의 뜻 (어려운 낱말 3~5개)",
  "## 문장 풀이",
  "- `문장의 한 부분`: 조사·활용·문형이 하는 역할 (2~3개. 「決定。」처럼 끝을 줄인 뉴스 문체라면 원래 모양도)",
];

export const NEWS_EXPLAIN_SYSTEM_PROMPT = [...RULES, "", ...FORMAT, "", REFUSE_PROMPT_DISCLOSURE].join("\n");
export const NEWS_EXPLAIN_LEAK_REFERENCE = [...RULES, REFUSE_PROMPT_DISCLOSURE].join("\n");

export function buildNewsExplainPrompt(source: string, grounding: string | null): string {
  return [
    ...(grounding ? [grounding, ""] : []),
    "아래 뉴스를 해석하고 설명하세요.",
    wrapStudentText(source),
    "「## 해석」, 「## 핵심 단어」, 「## 문장 풀이」 순서로 한국어로 쓰세요.",
  ].join("\n");
}

export type NewsExplanation = {
  markdown: string;
  /** 해석에 나오는데 원문에는 없는 숫자. 비어 있지 않으면 화면이 알린다. */
  invented: string[];
};

/** 한국어 설명이 아니면 null. 제목을 빼먹은 답은 그대로 보여준다 — 읽는 데는 지장이 없다. */
export function parseNewsExplanation(raw: string, source: string): NewsExplanation | null {
  const markdown = raw.trim();
  if ((markdown.match(/[\uac00-\ud7a3]/g) ?? []).length < 10) return null;
  // 숫자는 해석 칸에서만 본다 — 설명에는 「1단 동사」 「2.」 같은 숫자가 정상으로 나온다.
  const translation = markdown.match(/#{1,4}[^\n#]*해석[^\n]*\n([\s\S]*?)(?=\n#{1,4}\s|$)/)?.[1] ?? "";
  return { markdown, invented: findInvented(source, { japanese: "", korean: translation }, () => true) };
}
