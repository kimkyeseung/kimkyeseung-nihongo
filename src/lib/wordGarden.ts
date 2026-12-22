// 단어 정원 — 단어장의 복습 일정(srs)을 식물의 성장 단계로 바꾼다. 전부 순수 함수이고 **저장하는 것이 없다**:
// 단계는 일정에서, 생김새는 단어 id에서 매번 계산한다. 따로 저장하면 일정과 정원이 어긋난다.
import { isDue, isMature, nextMatureStreak, reviewSrs, shouldGraduate, type SrsState } from "./srs";

/** 자라는 순서대로. */
export const GARDEN_STAGES = ["seed", "sprout", "leaf", "bud", "flower", "tree"] as const;
export type GardenStage = (typeof GARDEN_STAGES)[number];

export const GARDEN_STAGE_LABEL: Record<GardenStage, string> = {
  seed: "씨앗",
  sprout: "새싹",
  leaf: "잎",
  bud: "꽃봉오리",
  flower: "꽃",
  tree: "나무",
};

export type GardenEntry = { srs: SrsState; matureReviews?: number; graduatedAt?: number | null };
export type GardenRules = { matureDays: number; graduationReviews: number };

/**
 * 성장 단계. 꽃은 "외운 단어"(설정한 간격 이상), 나무는 졸업 — 목록의 칸과 같은 기준이라 둘이 다른 말을 하지 않는다.
 * 사이 단계는 "알아요"를 이어 갈 때의 간격(1 → 3 → 8 → 22일)에 맞췄다. **복습을 미뤄도 시들지 않는다**(간격은 그대로다).
 */
export function gardenStage(entry: GardenEntry, matureDays: number): GardenStage {
  if (entry.graduatedAt) return "tree";
  const { interval, reviewCount } = entry.srs;
  // 한 번도 복습하지 않았거나 모양이 어긋난 옛 값(백업 등)이면 씨앗.
  if (!(reviewCount > 0) || !Number.isFinite(interval)) return "seed";
  if (isMature(entry.srs, matureDays)) return "flower";
  if (interval >= 7) return "bud";
  if (interval >= 3) return "leaf";
  return "sprout";
}

/** 물 줄 때(복습할 때)가 됐나. 졸업한 단어는 복습에서 빠지므로 물도 안 준다. */
export function needsWater(entry: GardenEntry, now: number): boolean {
  return !entry.graduatedAt && isDue(entry.srs, now);
}

/** 때가 된 다음 복습에서 "알아요"하면 될 단계 — 복습이 실제로 하는 계산을 그대로 쓴다. */
export function stageAfterKnowing(entry: GardenEntry, rules: GardenRules): GardenStage {
  const streak = nextMatureStreak(entry.srs, true, entry.matureReviews ?? 0, rules.matureDays);
  const graduatedAt = entry.graduatedAt || (shouldGraduate(streak, rules.graduationReviews) ? 1 : null);
  return gardenStage({ srs: reviewSrs(entry.srs, true), graduatedAt }, rules.matureDays);
}

export function isGrowth(from: GardenStage, to: GardenStage): boolean {
  return GARDEN_STAGES.indexOf(to) > GARDEN_STAGES.indexOf(from);
}

export const FLOWER_KINDS = ["daisy", "blossom", "tulip", "sunflower", "bell"] as const;
export type FlowerKind = (typeof FLOWER_KINDS)[number];

/** 식물 그림의 색 — 화면 모드와 상관없는 그림이라 hex를 쓴다(밝은 풀밭·밤 풀밭 양쪽에서 보이는 색만). */
export const PETAL_COLORS = ["#ff7096", "#ff9f43", "#ffd23f", "#a06cff", "#4d9dff", "#ff5a4f", "#f8a5d8", "#fff3e0"] as const;
export const LEAF_COLORS = ["#3fa34d", "#5cb83a", "#2f9e77", "#7fb52c"] as const;

export type PlantLook = {
  kind: FlowerKind;
  petal: string;
  leaf: string;
  /** 좌우 뒤집기 */
  flip: boolean;
  /** 0.9~1.1 */
  scale: number;
  /** 흔들림이 한꺼번에 맞지 않게 하는 지연(초). */
  delay: number;
};

/** 단어마다 정해진 생김새. 같은 단어는 언제 봐도 같은 꽃이다 — 볼 때마다 바뀌면 "내 꽃"이 아니다. */
export function plantLook(wordId: string): PlantLook {
  let h = 2166136261;
  for (let i = 0; i < wordId.length; i++) h = Math.imul(h ^ wordId.charCodeAt(i), 16777619);
  // id가 연속된 숫자라 한 번 더 섞지 않으면 나란히 담은 단어가 비슷한 꽃이 된다.
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  return {
    kind: pick(FLOWER_KINDS),
    petal: pick(PETAL_COLORS),
    leaf: pick(LEAF_COLORS),
    flip: next() < 0.5,
    scale: 0.9 + next() * 0.2,
    delay: -next() * 4,
  };
}
