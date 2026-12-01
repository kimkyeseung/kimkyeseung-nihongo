import { describe, expect, it } from "vitest";
import {
  countByLabel,
  filterByLabel,
  filteredNavWindow,
  labelName,
  MAX_LABELS_PER_KANJI,
  normalizeLabelName,
  sanitizeLabelState,
  toggleLabel,
} from "./kanjiLabels";

const list = ["一", "二", "三", "四", "五"].map((kanji) => ({ kanji }));

describe("toggleLabel", () => {
  it("붙이면 라벨 표 순서로 정렬하고, 다시 누르면 뗀다", () => {
    const a = toggleLabel(["purple"], "yellow");
    expect(a).toEqual({ next: ["yellow", "purple"], ok: true });
    expect(toggleLabel(a.next, "purple")).toEqual({ next: ["yellow"], ok: true });
  });

  it(`${MAX_LABELS_PER_KANJI}개가 차면 새로 못 붙이지만 떼기는 된다`, () => {
    const full = ["yellow", "red", "orange", "green"] as const;
    expect(toggleLabel(full, "sky")).toEqual({ next: [...full], ok: false });
    expect(toggleLabel(full, "red").next).toEqual(["yellow", "orange", "green"]);
  });
});

describe("라벨 이름", () => {
  it("비우면 기본 이름, 노랑의 기본 이름은 즐겨찾기", () => {
    expect(labelName("yellow", {})).toBe("즐겨찾기");
    expect(labelName("red", { red: "헷갈림" })).toBe("헷갈림");
    expect(labelName("red", { red: "  " })).toBe("빨강");
  });

  it("공백을 정리하고 12자로 자른다", () => {
    expect(normalizeLabelName("  시험   전에  ")).toBe("시험 전에");
    expect(normalizeLabelName("가".repeat(20))).toHaveLength(12);
    expect(normalizeLabelName("   ")).toBeNull();
  });
});

describe("필터", () => {
  const map = { 二: ["yellow" as const], 四: ["yellow" as const, "red" as const] };

  it("라벨이 붙은 글자만, 목록 순서대로", () => {
    expect(filterByLabel(list, map, "yellow").map((k) => k.kanji)).toEqual(["二", "四"]);
    expect(filterByLabel(list, map, "sky")).toEqual([]);
  });

  it("라벨별 개수", () => {
    const counts = countByLabel(map);
    expect(counts.yellow).toBe(2);
    expect(counts.red).toBe(1);
    expect(counts.gray).toBe(0);
  });
});

describe("sanitizeLabelState — 백업 파일은 믿지 않는다", () => {
  it("모르는 id·중복·한 글자가 아닌 키·5개 이상을 버린다", () => {
    const state = sanitizeLabelState({
      names: { yellow: " 별표 ", pink: "x", red: 3, green: "" },
      byKanji: {
        水: ["red", "red", "pink", "yellow"],
        火: ["yellow", "red", "orange", "green", "sky"],
        水火: ["yellow"],
        木: [],
        金: "yellow",
      },
    });
    expect(state.names).toEqual({ yellow: "별표" });
    expect(state.byKanji).toEqual({ 水: ["yellow", "red"], 火: ["yellow", "red", "orange", "green"] });
  });

  it("모양이 틀리면 빈 상태", () => {
    expect(sanitizeLabelState(null)).toEqual({ names: {}, byKanji: {} });
    expect(sanitizeLabelState("x")).toEqual({ names: {}, byKanji: {} });
  });
});

describe("filteredNavWindow — 필터 기준 이전·다음", () => {
  it("목록 안이면 양옆", () => {
    expect(filteredNavWindow(list, "三")).toEqual({ index: 2, prev: list[1], next: list[3], total: 5 });
    expect(filteredNavWindow(list, "一")?.prev).toBeUndefined();
    expect(filteredNavWindow(list, "五")?.next).toBeUndefined();
  });

  it("보는 중에 빠졌으면 빠지기 전 자리의 가장 가까운 남은 글자", () => {
    const before = [list[0], list[2], list[3], list[4]]; // 一 三 四 五
    const after = [list[0], list[4]]; // 三·四가 빠졌다 — 지금 보는 글자는 三
    expect(filteredNavWindow(after, "三", before)).toEqual({ index: -1, prev: list[0], next: list[4], total: 2 });
  });

  it("끝에 있던 글자가 빠지면 그쪽은 비어 있다", () => {
    expect(filteredNavWindow([list[0]], "二", [list[0], list[1]])).toEqual({
      index: -1,
      prev: list[0],
      next: undefined,
      total: 1,
    });
  });

  it("필터와 상관없는 글자면 null — 급수 전체로 넘긴다", () => {
    expect(filteredNavWindow([list[1]], "五")).toBeNull();
    expect(filteredNavWindow([list[1]], "五", [list[1]])).toBeNull();
  });
});
