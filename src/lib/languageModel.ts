import type { ChatTurn } from "./chatHistory";
import type { LanguageModelInitialPrompt } from "../types/languageModel";

/** 이 브라우저에 Chrome 온디바이스 Prompt API(window.LanguageModel) 자체가 있는지만 확인한다.
 *  (모델 다운로드 여부는 별개 — 그건 useLanguageModel의 availability()가 담당) */
export function isPromptApiSupported(): boolean {
  return typeof window !== "undefined" && "LanguageModel" in window && Boolean(window.LanguageModel);
}

/**
 * `LanguageModel.create()`의 `initialPrompts` — 시스템 지시는 **반드시 여기 맨 앞**에 넣는다. 옛 `systemPrompt` 옵션은
 * 지금 Chrome이 오류 없이 무시해서, 모델이 지시를 한 줄도 못 받은 채 그럴듯하게 답했다.
 */
export function buildInitialPrompts(systemPrompt: string, history: readonly ChatTurn[] = []): LanguageModelInitialPrompt[] {
  return [...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []), ...history];
}
