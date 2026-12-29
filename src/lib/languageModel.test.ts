import { describe, expect, it } from "vitest";
import { buildInitialPrompts } from "./languageModel";

describe("내장 AI 세션에 미리 넣는 대화", () => {
  it("앞선 대화가 없어도 시스템 지시를 맨 앞에 넣는다", () => {
    expect(buildInitialPrompts("지시")).toEqual([{ role: "system", content: "지시" }]);
    expect(buildInitialPrompts("지시", [{ role: "user", content: "질문" }])).toEqual([
      { role: "system", content: "지시" },
      { role: "user", content: "질문" },
    ]);
  });

  it("지시가 없으면 빈 시스템 턴을 만들지 않는다", () => {
    expect(buildInitialPrompts("")).toEqual([]);
  });
});
