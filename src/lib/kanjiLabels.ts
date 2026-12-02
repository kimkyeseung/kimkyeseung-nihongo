// 한자 라벨 — 학습자가 한자에 붙이는 색·도형 표시(즐겨찾기 등). 전부 순수 함수다.
//
// 라벨은 **8개 고정**이고 학습자는 이름만 바꾼다(만들기·지우기 없음 — 관리 화면이 단순해진다).
// 색만으로 가르면 색맹 사용자와 격자의 작은 칸에서 헷갈려서 색마다 도형을 하나씩 묶었다.
// 틀려도 화면은 그럴듯한 코드라(필터가 엉뚱한 글자를 보여주거나, 넘기기가 필터 밖으로 샌다)
// `kanjiLabels.test.ts`가 고정한다.

import type { KanjiEntry } from "../types/kanji";

export const KANJI_LABEL_IDS = ["yellow", "red", "orange", "green", "sky", "blue", "purple", "gray"] as const;
export type KanjiLabelId = (typeof KANJI_LABEL_IDS)[number];

export type KanjiLabelStyle = {
  id: KanjiLabelId;
  shape: string;
  /** 이름을 비워 두면 보이는 이름 */
  defaultName: string;
  /** 도형 색 — Tailwind가 찾을 수 있게 클래스 문자열을 통째로 적는다. */
  text: string;
  /** 작은 점(한자 칩의 라벨 표시) 배경 */
  dot: string;
  /** 칩 배경·테두리 */
  chip: string;
};

// 무채색이 아니라 다크 모드 반전("다크 모드" 절)과 상관없다. 회색만 gray-*라 같이 뒤집히는데, 어두운 바탕에서도
// 읽히는 쪽으로 뒤집히므로 괜찮다.
export const KANJI_LABELS: readonly KanjiLabelStyle[] = [
  { id: "yellow", shape: "★", defaultName: "즐겨찾기", text: "text-yellow-500", dot: "bg-yellow-500", chip: "bg-yellow-400/15 border-yellow-400/50" },
  { id: "red", shape: "●", defaultName: "빨강", text: "text-red-500", dot: "bg-red-500", chip: "bg-red-500/10 border-red-500/40" },
  { id: "orange", shape: "▲", defaultName: "주황", text: "text-orange-500", dot: "bg-orange-500", chip: "bg-orange-500/10 border-orange-500/40" },
  { id: "green", shape: "■", defaultName: "초록", text: "text-green-600", dot: "bg-green-600", chip: "bg-green-500/10 border-green-500/40" },
  { id: "sky", shape: "◆", defaultName: "하늘", text: "text-sky-500", dot: "bg-sky-500", chip: "bg-sky-500/10 border-sky-500/40" },
  { id: "blue", shape: "▼", defaultName: "파랑", text: "text-blue-600", dot: "bg-blue-600", chip: "bg-blue-600/10 border-blue-600/40" },
  { id: "purple", shape: "♥", defaultName: "보라", text: "text-purple-500", dot: "bg-purple-500", chip: "bg-purple-500/10 border-purple-500/40" },
  { id: "gray", shape: "✚", defaultName: "회색", text: "text-gray-500", dot: "bg-gray-500", chip: "bg-gray-500/10 border-gray-500/40" },
];

export const FAVORITE_LABEL: KanjiLabelId = "yellow";

/** 한 한자에 붙일 수 있는 라벨 수(사용자 결정). */
export const MAX_LABELS_PER_KANJI = 4;

/** 라벨 이름 최대 글자 수 */
export const MAX_LABEL_NAME = 12;

export type KanjiLabelNames = Partial<Record<KanjiLabelId, string>>;
export type KanjiLabelMap = Record<string, KanjiLabelId[]>;

export function isKanjiLabelId(value: unknown): value is KanjiLabelId {
  return typeof value === "string" && (KANJI_LABEL_IDS as readonly string[]).includes(value);
}

export function labelStyle(id: KanjiLabelId): KanjiLabelStyle {
  return KANJI_LABELS.find((l) => l.id === id)!;
}

/** 학습자가 정한 이름, 없으면 기본 이름. */
export function labelName(id: KanjiLabelId, names: KanjiLabelNames): string {
  return names[id]?.trim() || labelStyle(id).defaultName;
}

/** 이름 입력값 다듬기 — 빈칸이면 null(기본 이름으로 돌아간다). */
export function normalizeLabelName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL_NAME);
  return name || null;
}

/**
 * 라벨 붙이기/떼기. 이미 붙어 있으면 뗀다. 4개가 찬 상태에서 새로 붙이려 하면 `ok: false`이고 그대로다.
 * 순서는 라벨 표 순서로 맞춘다(붙인 순서대로 두면 같은 라벨 묶음이 칸마다 다르게 보인다).
 */
export function toggleLabel(
  current: readonly KanjiLabelId[],
  id: KanjiLabelId
): { next: KanjiLabelId[]; ok: boolean } {
  if (current.includes(id)) return { next: current.filter((l) => l !== id), ok: true };
  if (current.length >= MAX_LABELS_PER_KANJI) return { next: [...current], ok: false };
  const set = new Set([...current, id]);
  return { next: KANJI_LABEL_IDS.filter((l) => set.has(l)), ok: true };
}

/** 라벨별로 붙은 한자 수(모든 급수). */
export function countByLabel(map: KanjiLabelMap): Record<KanjiLabelId, number> {
  const counts = Object.fromEntries(KANJI_LABEL_IDS.map((id) => [id, 0])) as Record<KanjiLabelId, number>;
  for (const ids of Object.values(map)) for (const id of ids) counts[id] += 1;
  return counts;
}

/** 이 라벨이 붙은 한자만(목록 순서 유지). */
export function filterByLabel<T extends Pick<KanjiEntry, "kanji">>(
  list: readonly T[],
  map: KanjiLabelMap,
  id: KanjiLabelId
): T[] {
  return list.filter((k) => map[k.kanji]?.includes(id));
}

/**
 * 저장값(또는 백업 파일) 검사. 모르는 라벨 id·중복·5개 이상·한 글자가 아닌 키는 버린다.
 * 이름은 다듬고 빈 이름은 뺀다.
 */
export function sanitizeLabelState(raw: unknown): { names: KanjiLabelNames; byKanji: KanjiLabelMap } {
  const names: KanjiLabelNames = {};
  const byKanji: KanjiLabelMap = {};
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const rawNames = obj.names && typeof obj.names === "object" ? (obj.names as Record<string, unknown>) : {};
  for (const [id, value] of Object.entries(rawNames)) {
    if (!isKanjiLabelId(id) || typeof value !== "string") continue;
    const name = normalizeLabelName(value);
    if (name) names[id] = name;
  }

  const rawMap = obj.byKanji && typeof obj.byKanji === "object" ? (obj.byKanji as Record<string, unknown>) : {};
  for (const [kanji, value] of Object.entries(rawMap)) {
    if ([...kanji].length !== 1 || !Array.isArray(value)) continue;
    const set = new Set(value.filter(isKanjiLabelId));
    const ids = KANJI_LABEL_IDS.filter((id) => set.has(id)).slice(0, MAX_LABELS_PER_KANJI);
    if (ids.length) byKanji[kanji] = ids;
  }
  return { names, byKanji };
}

export type NavWindow<T> = { index: number; prev?: T; next?: T; total: number };

/**
 * 필터가 걸린 목록 안에서의 이전·다음.
 *
 * - 지금 글자가 목록에 있으면 그 자리의 양옆.
 * - **보는 중에 목록에서 빠졌으면**(라벨을 뗐다, 미완료만 보다가 학습 완료로 표시했다) 빠지기 전 목록(`before`)에서의
 *   자리를 기준으로, 지금 목록에 남아 있는 가장 가까운 앞·뒤 글자. 이때 `index`는 -1이다.
 *   목록이 바뀌었다고 화면이 튀면 안 된다 — 보던 글자는 그대로 두고 넘길 곳만 다시 잡는다.
 * - 둘 다 아니면(필터 밖의 글자를 주소나 관계 칩으로 열었다) null — 부르는 쪽이 급수 전체로 넘긴다.
 */
export function filteredNavWindow<T extends Pick<KanjiEntry, "kanji">>(
  list: readonly T[],
  current: string,
  before?: readonly T[]
): NavWindow<T> | null {
  const i = list.findIndex((k) => k.kanji === current);
  if (i >= 0) return { index: i, prev: list[i - 1], next: list[i + 1], total: list.length };

  const oldIndex = before ? before.findIndex((k) => k.kanji === current) : -1;
  if (!before || oldIndex < 0) return null;
  const remaining = new Set(list.map((k) => k.kanji));
  let prev: T | undefined;
  for (let j = oldIndex - 1; j >= 0; j--) {
    if (remaining.has(before[j].kanji)) {
      prev = list.find((k) => k.kanji === before[j].kanji);
      break;
    }
  }
  let next: T | undefined;
  for (let j = oldIndex + 1; j < before.length; j++) {
    if (remaining.has(before[j].kanji)) {
      next = list.find((k) => k.kanji === before[j].kanji);
      break;
    }
  }
  return { index: -1, prev, next, total: list.length };
}
