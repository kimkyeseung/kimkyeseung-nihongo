import { describe, expect, it } from "vitest";
import { parseNewsLine, parseNewsTemplate, wikipediaUrl } from "./japanNews";

// 위키 문법을 잘못 걷어내면 말이 빠진 문장이 멀쩡한 소식처럼 뜬다. 콘솔은 조용하다. (예문은 지어낸 소식이다)
describe("소식 원문 읽기", () => {
  it("링크는 보이는 말만 남기고 문서 제목을 모은다", () => {
    expect(parseNewsLine("[[青山市]]は[[図書館 (建物)|図書館]]の建て替えを'''決定'''。")).toEqual({
      text: "青山市は図書館の建て替えを決定。",
      articles: ["青山市", "図書館 (建物)"],
    });
  });

  it("그림·주석·각주·위키뉴스 표시·「（画像）」를 걷어낸다", () => {
    const line =
      "[[ファイル:A.jpg|right|150px|alt=[[駅]]の写真]]<!-- 메모 -->[[青山駅]]（画像）が開業。<ref>[http://x y]</ref>新しい路線も通る。{{n|駅が開業}}";
    expect(parseNewsLine(line)?.text).toBe("青山駅が開業。新しい路線も通る。");
  });

  it("仮リンク는 보이는 말로 바꾼다", () => {
    expect(parseNewsLine("{{仮リンク|山田号|en|Yamada (ship)}}が港に着いた。")?.text).toBe("山田号が港に着いた。");
    expect(parseNewsLine("{{仮リンク|山田号 (船)|en|Yamada|label=山田号}}が港に着いた。")?.text).toBe("山田号が港に着いた。");
  });

  it("모르는 틀이 남으면 말이 빠진 문장을 보여주지 않고 버린다", () => {
    expect(parseNewsLine("{{JPN}}が決勝で勝って優勝した。")).toBeNull();
    expect(parseNewsLine("[[青山市]が図書館を建てると決めた。")?.articles ?? []).toEqual([]);
  });

  it("이름공간 링크는 문서로 세지 않는다", () => {
    expect(parseNewsLine("[[:en:Tokyo|東京]]で大きな祭りが開かれた。")).toEqual({ text: "東京で大きな祭りが開かれた。", articles: [] });
  });

  it("대문에 실리는 구간만 읽는다 — 편집 안내의 * 줄은 소식이 아니다", () => {
    const template = [
      "* 最新の出来事を上から追加して下さい。",
      "<onlyinclude>{{#ifeq:{{{mode}}}|simple||}}",
      "* [[青山市]]は図書館の建て替えを決定。",
      "** これは下の段の説明なので読まない。",
      "* [[青山市]]は図書館の建て替えを決定。",
      "* 港に新しい船が着いた。",
      "</onlyinclude>",
      "* 編集方法の説明がここにあります。",
    ].join("\n");
    expect(parseNewsTemplate(template).map((i) => i.text)).toEqual(["青山市は図書館の建て替えを決定。", "港に新しい船が着いた。"]);
    expect(parseNewsTemplate("모양이 바뀐 틀")).toEqual([]);
  });

  it("문서 주소는 제목으로 만든다", () => {
    expect(wikipediaUrl("閣議 (日本)")).toBe(`https://ja.wikipedia.org/wiki/${encodeURIComponent("閣議_(日本)")}`);
    expect(new URL(wikipediaUrl("../../evil?x=1#y")).pathname.startsWith("/wiki/")).toBe(true);
  });
});
