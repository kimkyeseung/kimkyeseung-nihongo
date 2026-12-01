import { JLPT_LEVELS, type JlptLevel } from "../types/jlpt";
import { isKanjiLabelId, type KanjiLabelId } from "./kanjiLabels";

/** 한자 목록의 학습 상태 필터. */
export type KanjiFilter = "all" | "unlearned" | "learned";

/** 한자 페이지 격자를 정하는 값 넷 — 주소(`/kanji?lv=N4&st=unlearned&lb=red&all=1`)에 싣는다. */
export type KanjiViewParams = {
  level: JlptLevel;
  filter: KanjiFilter;
  labelFilter: KanjiLabelId | null;
  /** 라벨 필터가 켜졌을 때 "모든 급수"를 보는지. 라벨이 없으면 뜻이 없다(라벨을 고르면 기본이 참이다). */
  labelAllLevels: boolean;
};

function isJlptLevel(value: unknown): value is JlptLevel {
  return typeof value === "string" && (JLPT_LEVELS as readonly string[]).includes(value);
}

/**
 * 주소에서 필터를 읽는다. **`lv`가 없으면 null** — "필터가 아직 주소에 실리지 않은 주소"(하단 네비·`/kanji?k=水`
 * 링크로 들어옴)라는 뜻이고, 페이지가 저장된 설정으로 채워 넣는다. `lv`가 있으면 나머지가 없는 것은 기본값이다
 * (그래야 "전체"로 돌아간 기록이 저장된 값을 따라가지 않는다). 모르는 값(백업·손으로 친 주소)은 기본값으로 읽는다.
 */
export function parseKanjiViewParams(params: URLSearchParams): KanjiViewParams | null {
  const level = params.get("lv");
  if (!isJlptLevel(level)) return null;
  const st = params.get("st");
  const lb = params.get("lb");
  const labelFilter = isKanjiLabelId(lb) ? lb : null;
  return {
    level,
    filter: st === "unlearned" || st === "learned" ? st : "all",
    labelFilter,
    labelAllLevels: labelFilter === null ? true : params.get("all") === "1",
  };
}

/** 필터(+ 열린 한자 `k`)를 주소 쿼리로. 기본값은 싣지 않는다 — 주소가 짧아야 공유·눈으로 읽기 좋다. */
export function kanjiViewSearch(view: KanjiViewParams, k?: string | null): URLSearchParams {
  const params = new URLSearchParams();
  params.set("lv", view.level);
  if (view.filter !== "all") params.set("st", view.filter);
  if (view.labelFilter) {
    params.set("lb", view.labelFilter);
    if (view.labelAllLevels) params.set("all", "1");
  }
  if (k) params.set("k", k);
  return params;
}

/** 두 필터가 격자를 똑같이 그리는지 — 같은 탭을 또 눌러 기록이 한 칸 더 쌓이지 않게. */
export function sameKanjiView(a: KanjiViewParams, b: KanjiViewParams): boolean {
  return kanjiViewSearch(a).toString() === kanjiViewSearch(b).toString();
}
