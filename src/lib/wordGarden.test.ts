import { describe, expect, it } from "vitest";
import { createInitialSrs, reviewSrs, splitWordbook, type SrsState } from "./srs";
import {
  FLOWER_KINDS,
  gardenStage,
  isGrowth,
  needsWater,
  PETAL_COLORS,
  plantLook,
  stageAfterKnowing,
  type GardenEntry,
} from "./wordGarden";

// 단계가 어긋나도 화면에는 그럴듯한 꽃이 핀다 — 목록에서 "외운 단어"인데 정원에선 새싹인 식으로 조용히 틀린다.
const RULES = { matureDays: 21, graduationReviews: 2 };
const srs = (over: Partial<SrsState>): SrsState => ({ interval: 1, easeFactor: 2.5, dueAt: 0, reviewCount: 1, ...over });

describe("단어 정원", () => {
  it("「알아요」를 이어 가면 씨앗에서 꽃까지 한 단계씩 자란다", () => {
    let s = createInitialSrs();
    const seen = [gardenStage({ srs: s }, 21)];
    for (let i = 0; i < 4; i++) {
      s = reviewSrs(s, true);
      seen.push(gardenStage({ srs: s }, 21));
    }
    expect(seen).toEqual(["seed", "sprout", "leaf", "bud", "flower"]);
  });

  it("꽃·나무는 목록의 외운 단어·졸업과 같은 기준이다(설정한 간격마다)", () => {
    for (const matureDays of [14, 21, 30, 60]) {
      for (const interval of [1, 3, 7, 13, 14, 21, 29, 30, 60, 170]) {
        for (const graduatedAt of [null, 5]) {
          const entry: GardenEntry = { srs: srs({ interval }), graduatedAt };
          const { mature, graduated } = splitWordbook([entry], matureDays);
          const stage = gardenStage(entry, matureDays);
          expect(stage === "flower").toBe(mature.length === 1);
          expect(stage === "tree").toBe(graduated.length === 1);
        }
      }
    }
  });

  it("미뤄 둔 단어는 시들지 않고 물만 필요하다 — 졸업한 단어는 물도 필요 없다", () => {
    const late: GardenEntry = { srs: srs({ interval: 8, dueAt: 0 }) };
    expect(gardenStage(late, 21)).toBe("bud");
    expect(needsWater(late, 1e15)).toBe(true);
    expect(needsWater({ ...late, graduatedAt: 1 }, 1e15)).toBe(false);
    expect(needsWater({ srs: srs({ dueAt: 2e15 }) }, 1e15)).toBe(false);
  });

  it("다음에 알면 될 단계는 실제 복습 결과와 같다", () => {
    expect(stageAfterKnowing({ srs: createInitialSrs() }, RULES)).toBe("sprout");
    expect(stageAfterKnowing({ srs: srs({ interval: 8, reviewCount: 3 }) }, RULES)).toBe("flower");
    // 외운 뒤 두 번째 "알아요"에 졸업한다.
    expect(stageAfterKnowing({ srs: srs({ interval: 22 }), matureReviews: 0 }, RULES)).toBe("flower");
    expect(stageAfterKnowing({ srs: srs({ interval: 60 }), matureReviews: 1 }, RULES)).toBe("tree");
    expect(stageAfterKnowing({ srs: srs({ interval: 60 }), matureReviews: 9 }, { ...RULES, graduationReviews: 0 })).toBe("flower");
  });

  it("모양이 어긋난 값은 씨앗으로 본다", () => {
    expect(gardenStage({ srs: srs({ interval: NaN }) }, 21)).toBe("seed");
    expect(gardenStage({ srs: srs({ reviewCount: NaN }) }, 21)).toBe("seed");
  });

  it("자란 것만 성장이다", () => {
    expect(isGrowth("seed", "sprout")).toBe(true);
    expect(isGrowth("flower", "sprout")).toBe(false);
    expect(isGrowth("leaf", "leaf")).toBe(false);
  });

  it("생김새는 단어마다 정해져 있고, 나란한 id도 고르게 갈린다", () => {
    expect(plantLook("1358280")).toEqual(plantLook("1358280"));
    const looks = Array.from({ length: 400 }, (_, i) => plantLook(String(1358280 + i * 10)));
    for (const kind of FLOWER_KINDS) expect(looks.filter((l) => l.kind === kind).length).toBeGreaterThan(40);
    for (const petal of PETAL_COLORS) expect(looks.filter((l) => l.petal === petal).length).toBeGreaterThan(20);
  });
});
