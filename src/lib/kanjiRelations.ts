import { use } from "react";

/**
 * 한자끼리의 관계 — 비슷하게 생긴 한자(同/向), 이 한자에 들어 있는 한자(仕 → 士),
 * 이 한자가 들어간 한자(士 → 仕). 전부 `scripts/data/build-kanji-relations.mjs`가 KanjiVG의
 * 부품 구조와 획 모양으로 미리 계산해 둔 것이다(LLM 아님 — 한자 모양은 사전적 사실이다).
 *
 * 파일 모양은 `{ "同": { s: "向周", p: "口", u: "銅筒" } }` — 한 글자씩 이어 붙인 문자열.
 */
export type KanjiRelationsData = Record<string, { s?: string; p?: string; u?: string }>;

export type KanjiRelations = {
  /** 비슷하게 생긴 한자 */
  similar: string[];
  /** 이 한자에 들어 있는 한자(부품) */
  parts: string[];
  /** 이 한자가 들어간 한자 */
  usedIn: string[];
};

/**
 * 데이터에서 한 글자의 관계를 꺼낸다. `known`(앱에 있는 한자인지)로 거른다 — 눌러서 열 수 없는
 * 칩을 그리면 안 된다. 셋에 같은 글자가 겹치면 앞 칸(비슷한 한자)에만 둔다(大/太는 비슷하면서
 * 들어간 한자이기도 하다).
 */
export function relationsFor(
  data: KanjiRelationsData,
  kanji: string,
  known: (char: string) => boolean
): KanjiRelations {
  const row = data[kanji] ?? {};
  const seen = new Set([kanji]);
  const take = (s: string | undefined) =>
    [...(s ?? "")].filter((c) => {
      if (seen.has(c) || !known(c)) return false;
      seen.add(c);
      return true;
    });
  const similar = take(row.s);
  return { similar, parts: take(row.p), usedIn: take(row.u) };
}

/**
 * 부수 — 亻·氵·艹·⻌처럼 앱 한자 목록에는 없지만 한자의 부수로 쓰이는 모양(`kanji-radicals.json`, 64개).
 * 빌드 스크립트가 KanjiVG(자리·원래 글자)와 KANJIDIC2(뜻·한국 한자음·부수 번호)에서 만든다.
 */
export type RadicalInfo = {
  /** 원래 글자(亻 → 人). 부수 번호가 같을 때만 있다. */
  o?: string;
  /** 강희 부수 번호 */
  n?: number;
  /** KanjiVG 자리(left·top·nyo…) — 가장 자주 놓이는 곳 */
  pos?: string;
  /** 이 모양 자체의 뜻(KANJIDIC2, 영어) */
  m?: string[];
  /** 원래 글자의 뜻 */
  om?: string[];
  /** 한국 한자음(이 모양, 없으면 원래 글자) */
  k?: string;
  /** 이 부수가 바로 밑 부품으로 들어간 앱 한자 — 전부, 쉬운 급수·흔한 순 */
  u: string;
};
export type KanjiRadicalsData = Record<string, RadicalInfo>;

/**
 * 부수가 놓이는 자리의 이름. 한국에서 부수 자리를 부르는 일반 용어라(변·방·머리·발…) 사전 데이터가 아니라
 * 화면 문구로 둔다. 모르는 자리(none 등)는 이름을 붙이지 않는다.
 */
export const RADICAL_POSITION_LABEL: Record<string, string> = {
  left: "변 — 왼쪽",
  right: "방 — 오른쪽",
  top: "머리 — 위",
  bottom: "발 — 아래",
  kamae: "몸 — 둘러쌈",
  tare: "엄 — 위와 왼쪽",
  nyo: "받침 — 왼쪽과 아래",
};

/** 이 한자가 부수로 쓰일 때의 모양들(人 → 亻). */
export function radicalFormsOf(radicals: KanjiRadicalsData, kanji: string): string[] {
  return Object.keys(radicals).filter((r) => radicals[r].o === kanji);
}

// 한자 상세를 열 때만 받는다(kanjivg.ts와 같은 방식 — 호출부를 <Suspense>로 감쌀 것).
// 관계(약 70KB)와 부수(약 10KB)는 늘 같이 쓰므로 한 번에 받는다.
export type KanjiStructureData = { relations: KanjiRelationsData; radicals: KanjiRadicalsData };
let structurePromise: Promise<KanjiStructureData> | null = null;

function loadStructure(): Promise<KanjiStructureData> {
  structurePromise ??= Promise.all([
    import("../data/kanji-relations.json"),
    import("../data/kanji-radicals.json"),
  ]).then(([r, d]) => ({
    relations: r.default as KanjiRelationsData,
    radicals: d.default as KanjiRadicalsData,
  }));
  return structurePromise;
}

export function useKanjiStructureData(): KanjiStructureData {
  return use(loadStructure());
}
