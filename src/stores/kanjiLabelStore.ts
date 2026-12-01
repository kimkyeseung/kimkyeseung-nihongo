import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  normalizeLabelName,
  sanitizeLabelState,
  toggleLabel,
  type KanjiLabelId,
  type KanjiLabelMap,
  type KanjiLabelNames,
} from "../lib/kanjiLabels";

interface KanjiLabelState {
  /** 학습자가 바꾼 라벨 이름만(없으면 기본 이름) */
  names: KanjiLabelNames;
  /** 한자 → 붙은 라벨(라벨 표 순서, 4개까지) */
  byKanji: KanjiLabelMap;
  /** 붙이거나 뗀다. 4개가 차서 못 붙였으면 false. */
  toggle: (kanji: string, id: KanjiLabelId) => boolean;
  setName: (id: KanjiLabelId, raw: string) => void;
}

/**
 * 한자 라벨(즐겨찾기 등). 학습자가 직접 정리한 데이터라 **백업에 담는다**(`BACKUP_LOCAL_KEYS`).
 * 백업 파일은 믿지 않으므로 불러올 때 `sanitizeLabelState`로 모양을 다시 검사한다.
 * XP는 주지 않는다 — 정리 행동이지 학습 완료 행동이 아니다(붙였다 뗐다로 쌓이면 안 된다).
 */
export const useKanjiLabelStore = create<KanjiLabelState>()(
  persist(
    (set, get) => ({
      names: {},
      byKanji: {},
      toggle: (kanji, id) => {
        const { next, ok } = toggleLabel(get().byKanji[kanji] ?? [], id);
        if (!ok) return false;
        set((state) => {
          const byKanji = { ...state.byKanji };
          if (next.length) byKanji[kanji] = next;
          else delete byKanji[kanji];
          return { byKanji };
        });
        return true;
      },
      setName: (id, raw) =>
        set((state) => {
          const names = { ...state.names };
          const name = normalizeLabelName(raw);
          if (name) names[id] = name;
          else delete names[id];
          return { names };
        }),
    }),
    {
      name: "kanji-labels",
      partialize: (s) => ({ names: s.names, byKanji: s.byKanji }),
      merge: (persisted, current) => ({ ...current, ...sanitizeLabelState(persisted) }),
    }
  )
);
