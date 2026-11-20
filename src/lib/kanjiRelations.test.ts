import { describe, expect, it } from "vitest";
import relationsData from "../data/kanji-relations.json";
import kanjiData from "../data/kanji.json";
import { relationsFor, type KanjiRelationsData } from "./kanjiRelations";

// 비슷한 한자·부품은 틀려도 콘솔은 조용하다 — 화면에는 그럴듯한 칩이 뜨고, 눌러 본 학습자만
// "이게 왜 비슷하지?" 한다. 기준값(build-kanji-relations.mjs)을 고치면 여기 쌍부터 볼 것.
const data = relationsData as KanjiRelationsData;
const known = new Set((kanjiData as { kanji: string }[]).map((k) => k.kanji));
const isKnown = (c: string) => known.has(c);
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
      for (const s of [row.s, row.p, row.u]) {
        for (const o of s ?? "") {
          expect(o).not.toBe(c);
          expect(known.has(o)).toBe(true);
        }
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
