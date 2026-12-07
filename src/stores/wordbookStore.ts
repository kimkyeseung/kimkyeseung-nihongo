import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  createInitialSrs,
  nextMatureStreak,
  reviewSrs,
  shouldGraduate,
  type SrsState,
} from "../lib/srs";
import { reviewRules } from "./settingsStore";

export interface WordbookEntry {
  wordId: string;
  addedAt: number;
  mastered: boolean;
  groupIds: string[];
  srs: SrsState;
  /** 외운 단어(간격 21일 이상)가 된 뒤 연달아 "알아요"한 횟수. 옛 저장값에는 없다. */
  matureReviews?: number;
  /**
   * 졸업한 시각. 졸업한 단어는 목록·복습에서 빠지지만 **지우지는 않는다** — 뱃지(단어장 개수)가
   * 되돌아가지 않고, "다시 외우기"로 되살릴 수 있다. 옛 저장값에는 없다.
   */
  graduatedAt?: number | null;
}

export interface WordGroup {
  id: string;
  name: string;
}

interface WordbookState {
  entries: Record<string, WordbookEntry>;
  groups: WordGroup[];
  addWord: (wordId: string) => void;
  removeWord: (wordId: string) => void;
  restoreEntry: (entry: WordbookEntry) => void;
  toggleWord: (wordId: string) => void;
  isInWordbook: (wordId: string) => boolean;
  createGroup: (name: string) => void;
  deleteGroup: (groupId: string) => void;
  setWordGroups: (wordId: string, groupIds: string[]) => void;
  review: (wordId: string, know: boolean) => void;
  ungraduate: (wordId: string) => void;
}

export const useWordbookStore = create<WordbookState>()(
  persist(
    (set, get) => ({
      entries: {},
      groups: [],

      addWord: (wordId) =>
        set((state) => {
          if (state.entries[wordId]) return state;
          return {
            entries: {
              ...state.entries,
              [wordId]: {
                wordId,
                addedAt: Date.now(),
                mastered: false,
                groupIds: [],
                srs: createInitialSrs(),
              },
            },
          };
        }),

      removeWord: (wordId) =>
        set((state) => {
          const next = { ...state.entries };
          delete next[wordId];
          return { entries: next };
        }),

      restoreEntry: (entry) =>
        set((state) => ({ entries: { ...state.entries, [entry.wordId]: entry } })),

      toggleWord: (wordId) => {
        if (get().entries[wordId]) get().removeWord(wordId);
        else get().addWord(wordId);
      },

      isInWordbook: (wordId) => Boolean(get().entries[wordId]),

      createGroup: (name) =>
        set((state) => {
          const trimmed = name.trim();
          if (!trimmed) return state;
          return { groups: [...state.groups, { id: crypto.randomUUID(), name: trimmed }] };
        }),

      deleteGroup: (groupId) =>
        set((state) => ({
          groups: state.groups.filter((g) => g.id !== groupId),
          entries: Object.fromEntries(
            Object.entries(state.entries).map(([id, entry]) => [
              id,
              { ...entry, groupIds: entry.groupIds.filter((g) => g !== groupId) },
            ])
          ),
        })),

      setWordGroups: (wordId, groupIds) =>
        set((state) => {
          const entry = state.entries[wordId];
          if (!entry) return state;
          return { entries: { ...state.entries, [wordId]: { ...entry, groupIds } } };
        }),

      review: (wordId, know) =>
        set((state) => {
          const entry = state.entries[wordId];
          if (!entry) return state;
          // 기준은 설정에서 온다(외운 단어 간격·졸업 횟수).
          const rules = reviewRules();
          const matureReviews = nextMatureStreak(entry.srs, know, entry.matureReviews ?? 0, rules.matureDays);
          return {
            entries: {
              ...state.entries,
              [wordId]: {
                ...entry,
                // 모른다고 답한 단어에 ✓가 남아 있으면 목록이 거짓말을 한다.
                mastered: know,
                srs: reviewSrs(entry.srs, know),
                matureReviews,
                graduatedAt: shouldGraduate(matureReviews, rules.graduationReviews) ? Date.now() : null,
              },
            },
          };
        }),

      // 졸업한 단어를 다시 외우는 단어로. 다시 꺼낸 건 다시 공부하겠다는 뜻이라 일정도 처음부터다.
      ungraduate: (wordId) =>
        set((state) => {
          const entry = state.entries[wordId];
          if (!entry) return state;
          return {
            entries: {
              ...state.entries,
              [wordId]: {
                ...entry,
                mastered: false,
                srs: createInitialSrs(),
                matureReviews: 0,
                graduatedAt: null,
              },
            },
          };
        }),
    }),
    { name: "wordbook" }
  )
);
