import { create } from "zustand";
import type { EasyNews } from "../lib/easyNews";
import type { NewsExplanation } from "../lib/newsExplain";
import { fetchJapanNews, type NewsFeed } from "../lib/japanNews";

/** 이보다 오래된 목록은 페이지를 열 때 다시 받는다. 원문이 며칠에 한 번 바뀌므로 짧을 이유가 없다. */
const FRESH_MS = 30 * 60 * 1000;

interface NewsState {
  feed: NewsFeed | null;
  fetchedAt: number;
  status: "idle" | "loading" | "error";
  /** 소식 원문 → 쉬운 일본어. 만드는 데 오래 걸려서 다른 탭에 갔다 와도 남긴다. */
  easy: Record<string, EasyNews>;
  /** 소식 원문 → 해석·설명. */
  explained: Record<string, NewsExplanation>;
  load: (options?: { force?: boolean }) => Promise<void>;
  setEasy: (source: string, easy: EasyNews) => void;
  setExplained: (source: string, explanation: NewsExplanation) => void;
}

/** 요즘 일본 소식 — **메모리 전용**이다(며칠 묵은 소식이 되살아나는 것보다 새로 받는 편이 낫다). */
export const useNewsStore = create<NewsState>((set, get) => ({
  feed: null,
  fetchedAt: 0,
  status: "idle",
  easy: {},
  explained: {},
  load: async ({ force = false } = {}) => {
    const { status, feed, fetchedAt } = get();
    if (status === "loading" || (!force && feed && Date.now() - fetchedAt < FRESH_MS)) return;
    set({ status: "loading" });
    try {
      set({ feed: await fetchJapanNews(), fetchedAt: Date.now(), status: "idle" });
    } catch (err) {
      console.warn("[소식] 받지 못했습니다", err);
      // 전에 받아 둔 목록이 있으면 그대로 보여준다.
      set({ status: "error" });
    }
  },
  setEasy: (source, easy) => set((s) => ({ easy: { ...s.easy, [source]: easy } })),
  setExplained: (source, explanation) => set((s) => ({ explained: { ...s.explained, [source]: explanation } })),
}));
