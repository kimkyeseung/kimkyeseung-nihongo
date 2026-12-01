import { describe, expect, it } from "vitest";
import { kanjiViewSearch, parseKanjiViewParams, sameKanjiView, type KanjiViewParams } from "./kanjiViewParams";

const base: KanjiViewParams = { level: "N4", filter: "all", labelFilter: null, labelAllLevels: true };

describe("parseKanjiViewParams", () => {
  it("lv가 없으면 아직 주소에 실리지 않은 것(null)", () => {
    expect(parseKanjiViewParams(new URLSearchParams(""))).toBeNull();
    expect(parseKanjiViewParams(new URLSearchParams("k=水"))).toBeNull();
    expect(parseKanjiViewParams(new URLSearchParams("lv=N9"))).toBeNull();
  });

  it("lv만 있으면 나머지는 기본값 — 저장된 값을 따라가지 않는다", () => {
    expect(parseKanjiViewParams(new URLSearchParams("lv=N2"))).toEqual({ ...base, level: "N2" });
  });

  it("모르는 값은 기본값으로 읽는다", () => {
    expect(parseKanjiViewParams(new URLSearchParams("lv=N5&st=foo&lb=pink&all=1"))).toEqual({
      ...base,
      level: "N5",
    });
  });

  it("라벨이 있을 때만 all을 읽는다", () => {
    expect(parseKanjiViewParams(new URLSearchParams("lv=N4&lb=red"))).toEqual({
      ...base,
      labelFilter: "red",
      labelAllLevels: false,
    });
    expect(parseKanjiViewParams(new URLSearchParams("lv=N4&lb=red&all=1"))?.labelAllLevels).toBe(true);
  });
});

describe("kanjiViewSearch", () => {
  it("되읽으면 같은 값이 나온다", () => {
    const views: KanjiViewParams[] = [
      base,
      { ...base, filter: "unlearned" },
      { ...base, filter: "learned", labelFilter: "yellow", labelAllLevels: true },
      { ...base, level: "N1", labelFilter: "blue", labelAllLevels: false },
    ];
    for (const v of views) expect(parseKanjiViewParams(kanjiViewSearch(v))).toEqual(v);
  });

  it("열린 한자를 같이 싣는다(필터 뒤에)", () => {
    expect(kanjiViewSearch({ ...base, filter: "unlearned" }, "水").toString()).toBe(
      new URLSearchParams("lv=N4&st=unlearned&k=水").toString()
    );
  });

  it("라벨 없이 남은 labelAllLevels는 주소를 바꾸지 않는다", () => {
    expect(sameKanjiView(base, { ...base, labelAllLevels: false })).toBe(true);
    expect(sameKanjiView(base, { ...base, filter: "learned" })).toBe(false);
  });
});
