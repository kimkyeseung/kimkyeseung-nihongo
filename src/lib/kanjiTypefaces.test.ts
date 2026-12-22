import { describe, expect, it } from "vitest";
import kanjiData from "../data/kanji.json";
import {
  KANJI_TYPEFACES,
  parseFontUrls,
  SURPRISE_TYPEFACES,
  typefaceCssUrl,
  typefacesFor,
} from "./kanjiTypefaces";

// 서체가 어긋나도 글자는 뜬다 — 다른 글꼴로 조용히 대체되어 "붓글씨"라고 적힌 고딕을 보게 된다.
describe("서체 보기", () => {
  it("그 글자가 없는 서체는 뺀다", () => {
    for (let n = 0; n < 20; n++) {
      const ids = typefacesFor("塡", () => n / 20).map((t) => t.id);
      expect(ids).not.toContain("maru");
      expect(ids).not.toContain("handwriting");
      expect(ids).not.toContain("blob");
    }
    expect(typefacesFor("水")).toHaveLength(KANJI_TYPEFACES.length + 1);
  });

  it("깜짝 서체는 마지막 칸에 하나, 넷 다 나올 수 있다", () => {
    const last = [0, 0.3, 0.6, 0.99].map((r) => typefacesFor("水", () => r).at(-1)?.id);
    expect(last).toEqual(SURPRISE_TYPEFACES.map((t) => t.id));
  });

  it("앱 한자는 전부 서체가 6개 이상이다", () => {
    for (const { kanji } of kanjiData as { kanji: string }[]) {
      expect(typefacesFor(kanji).length).toBeGreaterThanOrEqual(6);
    }
  });

  it("주소에는 그 한 글자만 싣고, 기본 굵기는 적지 않는다", () => {
    const url = typefaceCssUrl("水", KANJI_TYPEFACES);
    expect(url).toContain("family=Klee+One:wght@600&");
    expect(url).toContain("family=Yuji+Syuku&");
    expect(url.endsWith("&text=%E6%B0%B4")).toBe(true);
  });

  it("CSS에서 글꼴마다 제 파일을 짝짓고, 다른 곳의 주소는 버린다", () => {
    const css = `@font-face {
  font-family: 'Klee One';
  font-weight: 600;
  src: url(https://fonts.gstatic.com/l/font?kit=a&skey=b&v=v1) format('woff2');
}
@font-face { font-family: 'Yuji Syuku'; src: url(https://fonts.gstatic.com/l/font?kit=c) format('woff2'); }
@font-face { font-family: 'X'; src: url(https://example.com/x.woff2); }`;
    expect([...parseFontUrls(css)]).toEqual([
      ["Klee One", "https://fonts.gstatic.com/l/font?kit=a&skey=b&v=v1"],
      ["Yuji Syuku", "https://fonts.gstatic.com/l/font?kit=c"],
    ]);
  });
});
