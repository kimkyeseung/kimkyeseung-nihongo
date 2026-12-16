import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import { describe, expect, it } from "vitest";
import { ANSWER_REMARK_PLUGINS } from "./markdownPlugins";

// 선생님 답변의 굵게. 깨지면 화면에 `**`가 그대로 남는데 콘솔은 조용하다.
const render = (text: string) => renderToStaticMarkup(createElement(Markdown, { remarkPlugins: ANSWER_REMARK_PLUGINS }, text));

describe("선생님 답변 마크다운 — 굵게", () => {
  it("실제로 받은 답변: 닫는 ** 앞이 따옴표, 뒤가 조사여도 굵게가 된다", () => {
    const html = render("`よろこんでくれました`는 **'기뻐해 주는 행동을 나에게 해 주었다'**는 의미로 쓰입니다.");
    expect(html).toContain("<strong>&#x27;기뻐해 주는 행동을 나에게 해 주었다&#x27;</strong>는");
    expect(html).not.toContain("**");
  });

  it("괄호·일본어 문장부호 뒤에 조사가 붙어도", () => {
    expect(render("**「だけ」**은 한정입니다.")).toContain("<strong>「だけ」</strong>은");
    expect(render("**'내장'**이나 **(호르몬)**은")).not.toContain("**");
  });

  it("평범한 굵게·표(GFM)는 그대로", () => {
    expect(render("이건 **중요**합니다.")).toContain("<strong>중요</strong>합니다");
    expect(render("| 형 | 예 |\n| - | - |\n| て형 | 食べて |")).toContain("<table>");
  });
});
