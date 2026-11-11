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

// 70KB라 한자 상세를 열 때만 받는다(kanjivg.ts와 같은 방식 — 호출부를 <Suspense>로 감쌀 것).
let relationsPromise: Promise<KanjiRelationsData> | null = null;

function loadRelations(): Promise<KanjiRelationsData> {
  relationsPromise ??= import("../data/kanji-relations.json").then((m) => m.default as KanjiRelationsData);
  return relationsPromise;
}

export function useKanjiRelationsData(): KanjiRelationsData {
  return use(loadRelations());
}
