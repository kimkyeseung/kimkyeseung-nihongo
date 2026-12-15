import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN, type SeoKanji } from "../../src/lib/kanjiSeo.ts";
import {
  buildPageHtml,
  buildSitemap,
  escapeHtml,
  jsonForScript,
  kanjiPageHead,
  pickExampleWords,
  renderKanjiArticle,
  renderStrokeStrip,
  type KanjiPageInput,
  type SeoWord,
} from "./kanjiPages.ts";

const root = path.resolve(import.meta.dirname, "../..");
const readJson = <T,>(file: string): T => JSON.parse(fs.readFileSync(path.join(root, file), "utf8")) as T;

// 빌드된 셸 대신 원본 index.html — 빌드는 <script>·<link>만 바꾸고, 찾는 자리(title·meta·#root)는 그대로다.
const shell = fs.readFileSync(path.join(root, "index.html"), "utf8");
const hun = readJson<Record<string, SeoKanji["koreanMeaning"]>>("src/data/kanji-hun.json");
const kanji = readJson<SeoKanji[]>("src/data/kanji.json").map((k) => (hun[k.kanji] ? { ...k, koreanMeaning: hun[k.kanji] } : k));
const byChar = new Map(kanji.map((k) => [k.kanji, k]));
const strokes = readJson<Record<string, string[]>>("src/data/kanjivg.json");

function word(partial: Partial<SeoWord> & { word: string }): SeoWord {
  return { id: partial.word, reading: "", common: false, jlptLevel: null, meaning: "", ...partial };
}

function inputFor(char: string, extra: Partial<KanjiPageInput> = {}): KanjiPageInput {
  return {
    entry: byChar.get(char)!,
    strokes: strokes[char],
    words: [word({ id: "1372190", word: "水曜日", reading: "すいようび", common: true, jlptLevel: "N5", koreanMeaning: ["수요일"] })],
    similar: [],
    parts: [],
    usedIn: [],
    radicals: [],
    prev: null,
    next: null,
    levelCount: 80,
    ...extra,
  };
}

describe("앱 셸에 끼워 넣기", () => {
  const input = inputFor("水", { prev: byChar.get("木")!, next: byChar.get("火")! });
  const html = buildPageHtml(shell, kanjiPageHead(input), renderKanjiArticle(input));

  it("제목·설명·og를 바꾸고 canonical을 하나만 붙인다", () => {
    expect(html).toContain("<title>水(물 수) — 일본어 한자 음독·훈독·획순 | JLPT N5</title>");
    expect(html).not.toContain("<title>김계승 일본어</title>");
    expect(html.match(/<meta name="description"/g)).toHaveLength(1);
    expect(html.match(/<link rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain(`<link rel="canonical" href="${SITE_ORIGIN}/kanji/%E6%B0%B4" />`);
    expect(html.match(/<meta property="og:title" content="水\(물 수\)/g)).toHaveLength(1);
  });

  it("#root 안에 본문이 들어가고 앱 스크립트는 그대로 남는다", () => {
    expect(html).toMatch(/<div id="root"><article class="seo">/);
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
    // 다크 모드를 첫 페인트 전에 칠하는 인라인 스크립트도 남아야 본문이 흰 화면으로 번쩍이지 않는다.
    expect(html).toContain('localStorage.getItem("appearance")');
  });

  it("셸 모양이 바뀌어 자리를 못 찾으면 조용히 넘어가지 않고 빌드를 멈춘다", () => {
    const head = kanjiPageHead(input);
    expect(() => buildPageHtml(shell.replace(/<meta name="description"[^>]*>/, ""), head, "")).toThrow(/meta description/);
    expect(() => buildPageHtml(shell.replace('<div id="root"></div>', '<div id="app"></div>'), head, "")).toThrow(/root/);
  });

  it("JSON-LD가 </script>로 블록을 빠져나가지 못한다", () => {
    expect(jsonForScript({ a: "</script><script>alert(1)</script>" })).not.toContain("<");
    const ld = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1];
    expect(ld).toBeTruthy();
    const parsed = JSON.parse(ld!) as Array<{ "@type": string }>;
    expect(parsed.map((p) => p["@type"])).toEqual(["DefinedTerm", "BreadcrumbList"]);
  });

  it("제목 속 따옴표·꺾쇠는 이스케이프된다", () => {
    const out = buildPageHtml(shell, { title: 'a"<b>', description: "x", path: "/x", jsonLd: {} }, "");
    expect(out).toContain("<title>a&quot;&lt;b&gt;</title>");
  });
});

describe("본문", () => {
  it("훈음·음독·훈독·활용 단어·앞뒤 한자 링크가 들어 있다", () => {
    const html = renderKanjiArticle(inputFor("水", { prev: byChar.get("木")!, next: byChar.get("火")! }));
    expect(html).toContain("<h1><span lang=\"ja\">水</span> 물 수</h1>");
    expect(html).toContain("スイ");
    expect(html).toContain("みず");
    expect(html).toContain('<a href="/word/1372190">');
    expect(html).toContain(`<a href="/kanji/${encodeURIComponent("木")}">`);
    expect(html).toContain(`<a href="/kanji/${encodeURIComponent("火")}">`);
    expect(html).toContain('<a href="/kanji/jlpt-n5">');
    expect(html).toContain('<a href="/about">');
  });

  it("주제 조사를 훈음의 받침으로 고른다", () => {
    expect(renderKanjiArticle(inputFor("水"))).toContain("「水」(물 수)는");
    expect(renderKanjiArticle(inputFor("日"))).toContain("「日」(날 일)은");
  });

  it("획순은 획마다 한 칸이고, 경로는 한 번만 적고, 크기는 획 수에 비례한다", () => {
    const paths = strokes["水"];
    const n = paths.length;
    const strip = renderStrokeStrip("水", paths);
    expect(strip.match(/<path /g)).toHaveLength(n);
    expect(strip.match(/<li>/g)).toHaveLength(n);
    // 묶음 정의(2n-1) + 칸마다 셋(첫 칸은 지난 획이 없어 둘).
    expect(strip.match(/<use /g)).toHaveLength(2 * n - 1 + 3 * n - 1);
    const frames = strip.split("<li>").slice(1);
    // 첫 칸: 1획만 강조, 지난 획 없음. 마지막 칸: 1~(n-1)획 묶음이 진하고 n획이 강조.
    expect(frames[0]).toContain('<use href="#seo-s1" class="seo-now"/>');
    expect(frames[0]).not.toContain("seo-done");
    expect(frames[n - 1]).toContain(`<use href="#seo-c${n - 1}" class="seo-done"/>`);
    expect(frames[n - 1]).toContain(`<use href="#seo-s${n}" class="seo-now"/>`);
    // 묶음은 앞 묶음 + 그 획 — c3 = c2 + s3.
    expect(strip).toContain('<g id="seo-c3"><use href="#seo-c2"/><use href="#seo-s3"/></g>');
    expect(renderStrokeStrip("水", [])).toBe("");
  });
});

describe("활용 단어", () => {
  it("흔한 단어 → 낮은 급수 → 짧은 단어 순", () => {
    const list = pickExampleWords("水", [
      word({ word: "水準", common: true, jlptLevel: "N2" }),
      word({ word: "水", common: true, jlptLevel: "N5" }),
      word({ word: "水曜日", common: true, jlptLevel: "N5" }),
      word({ word: "水母", common: false, jlptLevel: null }),
      word({ word: "火曜日", common: true, jlptLevel: "N5" }),
    ]);
    expect(list.map((w) => w.word)).toEqual(["水", "水曜日", "水準", "水母"]);
  });
});

describe("sitemap", () => {
  it("모든 주소가 절대 주소이고 ASCII다", () => {
    const xml = buildSitemap(["/", ...kanji.map((k) => `/kanji/${encodeURIComponent(k.kanji)}`)]);
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toHaveLength(kanji.length + 1);
    for (const loc of locs) {
      expect(loc.startsWith(SITE_ORIGIN)).toBe(true);
      expect(loc).toMatch(/^[\x21-\x7e]+$/);
    }
  });

  it("escapeHtml", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
});
