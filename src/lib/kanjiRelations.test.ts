import { describe, expect, it } from "vitest";
import relationsData from "../data/kanji-relations.json";
import radicalsData from "../data/kanji-radicals.json";
import kanjiData from "../data/kanji.json";
import {
  radicalFormsOf,
  relationsFor,
  type KanjiRadicalsData,
  type KanjiRelationsData,
} from "./kanjiRelations";

// 비슷한 한자·부품은 틀려도 콘솔은 조용하다 — 화면에는 그럴듯한 칩이 뜨고, 눌러 본 학습자만
// "이게 왜 비슷하지?" 한다. 기준값(build-kanji-relations.mjs)을 고치면 여기 쌍부터 볼 것.
const data = relationsData as KanjiRelationsData;
const known = new Set((kanjiData as { kanji: string }[]).map((k) => k.kanji));
const radicals = radicalsData as KanjiRadicalsData;
const isKnown = (c: string) => known.has(c) || radicals[c] !== undefined;
const rel = (c: string) => relationsFor(data, c, isKnown);

describe("비슷하게 생긴 한자", () => {
  it.each([
    ["同", "向"],
    ["向", "同"],
    ["未", "末"],
    ["末", "未"],
    ["待", "持"],
    ["大", "太"],
    ["大", "犬"],
    ["土", "士"],
    ["王", "玉"],
    ["晴", "情"],
    ["読", "続"],
    ["間", "開"],
    ["水", "氷"],
    // 자리를 맞바꾼 쌍 — 口+未 / 禾+口(사용자 보고), 木+主 / 王+朱, 扌+末 / 木+才, 日+比 / 比+白.
    ["味", "和"],
    ["和", "味"],
    ["柱", "珠"],
    ["抹", "材"],
    ["昆", "皆"],
    // 소리 부분(부수가 아닌 쪽)만 반대쪽으로 옮긴 쌍 — 咅, 甚, 其, 求, 采, 畐.
    ["部", "陪"],
    ["陪", "部"],
    ["勘", "堪"],
    ["期", "棋"],
    ["救", "球"],
    ["彩", "採"],
    ["副", "幅"],
    // 규칙으로는 못 잡아 직접 지정한 쌍(빌드 스크립트의 EXTRA_SIMILAR, 사용자 보고).
    ["別", "列"],
    ["列", "別"],
  ])("%s → %s", (a, b) => {
    expect(rel(a).similar).toContain(b);
  });

  it.each([
    // 같은 변(言·亻)만 겹치는 건 닮은 게 아니다.
    ["読", "調"],
    ["語", "話"],
    ["仕", "任"],
    // 같은 부품이라도 자리가 다르다(왼쪽 言 / 아래 言).
    ["読", "誓"],
    // 변 안에 든 부품(禾의 木)도 변이다.
    ["私", "本"],
    // 口 하나만 겹치는 작은 글자.
    ["石", "右"],
    // 부품이 좌우로 자리를 바꿨어도 바뀐 부품이 글자 대부분(75%)이 아니다(日·月 / 土·日).
    ["朝", "腸"],
    ["埋", "時"],
    // 옮긴 부품이 한쪽 글자의 부수다 — 부수를 옮겼을 뿐이다(計의 言, 軒의 車, 酒의 酉).
    ["信", "計"],
    ["軒", "陣"],
    ["配", "酒"],
  ])("%s ↛ %s", (a, b) => {
    expect(rel(a).similar).not.toContain(b);
  });
});

describe("부품 관계", () => {
  it("仕에는 士가 들어 있고, 士가 들어간 한자에 仕가 있다", () => {
    expect(rel("仕").parts).toContain("士");
    expect(rel("士").usedIn).toContain("仕");
  });

  it("한 단계만 본다 — 読에는 言·売만 있고, 売 안의 士·言 안의 口는 없다", () => {
    expect(rel("読").parts).toEqual(["言", "売"]);
    expect(rel("士").usedIn).not.toContain("読");
    expect(rel("士").usedIn).toContain("売");
    expect(rel("口").usedIn).not.toContain("読");
  });

  it("들어간 한자는 쉬운 급수부터 — 口의 첫 칸은 N5다", () => {
    const first = rel("口").usedIn[0];
    const entry = (kanjiData as { kanji: string; jlptLevel: string }[]).find((k) => k.kanji === first);
    expect(entry?.jlptLevel).toBe("N5");
  });

  it("데이터 전체: 자기 자신·앱에 없는 글자가 없고, 들어간 한자와 부품이 서로 맞는다", () => {
    for (const [c, row] of Object.entries(data)) {
      expect(known.has(c)).toBe(true);
      for (const s of [row.s, row.u]) {
        for (const o of s ?? "") {
          expect(o).not.toBe(c);
          expect(known.has(o)).toBe(true);
        }
      }
      // 부품에는 부수(亻·艹…)도 든다 — 부수는 앱 한자 목록에 없지만 부수 상세로 열린다.
      for (const o of row.p ?? "") {
        expect(o).not.toBe(c);
        expect(isKnown(o)).toBe(true);
      }
      for (const o of row.u ?? "") expect(data[o]?.p ?? "").toContain(c);
    }
  });
});

describe("relationsFor", () => {
  it("칸끼리 겹치면 앞 칸(비슷한 한자)에만 둔다", () => {
    const r = relationsFor({ 大: { s: "太犬", u: "犬天" } }, "大", () => true);
    expect(r).toEqual({ similar: ["太", "犬"], parts: [], usedIn: ["天"] });
  });

  it("앱에 없는 글자와 없는 행은 비운다", () => {
    expect(relationsFor({ 同: { s: "向X" } }, "同", (c) => c !== "X").similar).toEqual(["向"]);
    expect(relationsFor({}, "同", () => true)).toEqual({ similar: [], parts: [], usedIn: [] });
  });
});

// 부수(亻·氵·艹…) — 틀리면 "부수" 칩이 엉뚱한 글자(소리 부품·가나)에 붙거나, 부수 상세의 "들어간 한자"가
// 부품 칸과 어긋난다. 화면은 그럴듯하다.
describe("부수", () => {
  it("亻는 人의 변이고 仕·休에 들어 있다", () => {
    const r = radicals["亻"];
    expect(r.o).toBe("人");
    expect(r.pos).toBe("left");
    expect([...r.u]).toEqual(expect.arrayContaining(["仕", "休"]));
    expect(rel("仕").parts).toContain("亻");
    expect(radicalFormsOf(radicals, "人")).toContain("亻");
  });

  it.each([
    ["氵", "水"],
    ["艹", "艸"],
    ["扌", "手"],
    ["忄", "心"],
  ])("%s의 원래 글자는 %s", (r, o) => {
    expect(radicals[r]?.o).toBe(o);
  });

  it("앱 한자·가나·소리 부품은 부수로 넣지 않는다", () => {
    for (const r of Object.keys(radicals)) {
      expect(known.has(r)).toBe(false);
      expect(r).not.toMatch(/[぀-ヿ]/);
    }
    expect(radicals["侖"]).toBeUndefined();
    expect(radicals["莫"]).toBeUndefined();
  });

  it("들어간 한자는 전부 앱 한자이고, 그 한자의 부품 칸에 부수가 있다", () => {
    for (const [r, info] of Object.entries(radicals)) {
      expect(info.u.length).toBeGreaterThan(0);
      for (const c of info.u) {
        expect(known.has(c)).toBe(true);
        expect(data[c]?.p ?? "").toContain(r);
      }
    }
  });
});
