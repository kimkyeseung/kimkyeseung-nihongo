// 선생님 답변(MarkdownAnswer)의 remark 플러그인. 컴포넌트에서 떼어 둔 건 테스트하려고서다 — 굵게가 깨져도
// 콘솔은 조용하고 화면에 별표만 남는다.
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";

/**
 * **`remark-cjk-friendly`가 한국어·일본어 문장의 굵게를 살린다 (실제로 보고받았다).** CommonMark는 닫는 `**`의
 * 바로 앞이 문장부호이고 바로 뒤가 글자면 닫는 표시로 보지 않는다(flanking 규칙). 영어는 `**'word'**s` 같은 자리가
 * 드물지만 한국어는 `**'기뻐해 주었다'**는`처럼 조사가 바로 붙어서, 선생님 답변에 별표가 그대로 보였다. 프롬프트로
 * "조사가 붙는 자리에 굵게를 쓰지 말라"고 시켰지만 모델이 안 지켰다 — 코드로 고칠 수 있는 걸 프롬프트에 맡기지
 * 않는다(scriptPreference와 같은 교훈). 플러그인은 CJK 글자 옆의 `**`를 영어 낱말 경계처럼 읽게 한다.
 */
export const ANSWER_REMARK_PLUGINS = [remarkGfm, remarkCjkFriendly];
