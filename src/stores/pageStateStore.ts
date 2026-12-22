import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GardenStage } from "../lib/wordGarden";
import type { KanaTab, ScriptMode } from "../data/gojuon";
import type { InputScript } from "../hooks/useScriptInput";
import type { JlptLevel } from "../types/jlpt";
import type { WordExample } from "../lib/wordExamples";
import type { PracticeProblem } from "../lib/teacherPractice";
import { localDateKey } from "../lib/localDate";
import { THEME_STORAGE_KEY, type ThemePreference } from "../lib/theme";
import { DEBUG_STORAGE_KEY } from "../lib/debugMode";
import { isKanjiLabelId, type KanjiLabelId } from "../lib/kanjiLabels";
import type { KanjiFilter, KanjiViewParams } from "../lib/kanjiViewParams";
import type { LevelTestRun } from "../lib/levelTest/run";
import { LEVEL_TEST_RUN_VERSION } from "../types/levelTest";
import type { LevelTestProfile } from "../lib/levelTest/profile";

/**
 * 페이지를 떠났다 돌아와도 화면이 그대로이도록, 라우트 전환 때 사라지는 페이지 로컬 state를
 * 여기로 옮겨둔다. 라우트는 전부 lazy + AnimatePresence로 언마운트되기 때문에 `useState`에
 * 두면 탭을 옮기는 순간 초기화된다.
 *
 * 나누는 기준은 `conversationSessionStore`와 같다:
 * - **persist**: 설정처럼 다음에도 같은 값을 쓰고 싶은 것(급수·모드·옵션). 새로고침해도 남는다.
 * - **메모리 전용**: 방금 그 자리에서 만든 내용(검색어, LLM 결과, 복습 큐). 탭 이동에는
 *   살아남지만 새로고침하면 사라진다 — 오래된 결과가 되살아나는 게 더 이상하기 때문.
 *
 * 열려 있던 다이얼로그/시트(선택된 한자·가나 등)는 일부러 여기 넣지 않는다. 돌아왔을 때
 * 모달이 떠 있으면 오히려 당황스럽다.
 */

interface GojuonView {
  mode: ScriptMode;
  /**
   * 청음/탁음/요음/특수 탭. 히라가나 모드에서 `special`이 남아 있어도 지우지 않는다 —
   * 화면이 청음으로 대신 보여주고, 가타카나로 돌아오면 특수 탭이 그대로 열린다.
   */
  tab: KanaTab;
  setMode: (mode: ScriptMode) => void;
  setTab: (tab: KanaTab) => void;
}

// 옛 저장값에는 `tab`이 없지만 persist의 기본 merge가 얕은 병합이라 초기값("seion")이 남는다.
export const useGojuonView = create<GojuonView>()(
  persist(
    (set) => ({
      mode: "hiragana",
      tab: "seion",
      setMode: (mode) => set({ mode }),
      setTab: (tab) => set({ tab }),
    }),
    { name: "gojuon-view" }
  )
);

export type { KanjiFilter } from "../lib/kanjiViewParams";

interface KanjiView {
  level: JlptLevel;
  /** 넓은 화면의 격자 필터. 옛 저장값에는 없지만 persist의 얕은 병합이 초기값을 남긴다. */
  filter: KanjiFilter;
  /** 라벨 필터(하나만). null이면 끔. 좁은 화면에서도 보인다. */
  labelFilter: KanjiLabelId | null;
  /**
   * 라벨 필터가 켜져 있을 때 모든 급수를 볼지. 라벨은 급수를 가로지르는 모음이라 켜면 기본이 "모든 급수"이고,
   * 급수 탭을 누르면 그 안으로 좁힌다. 라벨 필터가 꺼져 있으면 쓰지 않는다.
   */
  labelAllLevels: boolean;
  setLevel: (level: JlptLevel) => void;
  setFilter: (filter: KanjiFilter) => void;
  setLabelFilter: (id: KanjiLabelId | null) => void;
  setLabelAllLevels: (all: boolean) => void;
  /** 서체 보기의 글자 효과(테두리·네온 등). 끄면 서체 모양만 비교할 수 있다. */
  typefaceEffects: boolean;
  toggleTypefaceEffects: () => void;
  /** 주소(`?lv=…`)에서 읽은 넷을 한 번에 — 한자 페이지가 주소를 따라 저장값을 맞출 때 쓴다. */
  setView: (view: KanjiViewParams) => void;
}

export const useKanjiView = create<KanjiView>()(
  persist(
    (set) => ({
      level: "N5",
      filter: "all",
      labelFilter: null,
      labelAllLevels: true,
      setLevel: (level) => set({ level }),
      setFilter: (filter) => set({ filter }),
      setLabelFilter: (labelFilter) => set({ labelFilter, labelAllLevels: true }),
      setLabelAllLevels: (labelAllLevels) => set({ labelAllLevels }),
      typefaceEffects: true,
      toggleTypefaceEffects: () => set((s) => ({ typefaceEffects: !s.typefaceEffects })),
      setView: ({ level, filter, labelFilter, labelAllLevels }) => set({ level, filter, labelFilter, labelAllLevels }),
    }),
    {
      name: "kanji-view",
      // 백업 파일에서도 돌아오는 값이라 라벨 id를 다시 검사한다(모르는 값이면 끈다).
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<KanjiView>;
        return {
          ...current,
          ...p,
          typefaceEffects: p.typefaceEffects !== false,
          labelFilter: isKanjiLabelId(p.labelFilter) ? p.labelFilter : null,
          labelAllLevels: typeof p.labelAllLevels === "boolean" ? p.labelAllLevels : true,
        };
      },
    }
  )
);

export const ALL_GROUP = "all";

export type WordbookMode = "review" | "list" | "garden";

interface WordbookView {
  /** 상단 탭 — 단어장의 단어 칸/문장 칸. */
  tab: "word" | "sentence";
  /** 정원은 단어 칸에만 있다 — 문장 칸은 이 값이면 목록을 보여준다. */
  mode: WordbookMode;
  activeGroup: string;
  /** 후리가나(문장의 ruby·단어 목록의 읽기). 끄면 읽기를 스스로 떠올려 보는 연습이 된다. */
  showFurigana: boolean;
  setTab: (tab: "word" | "sentence") => void;
  setMode: (mode: WordbookMode) => void;
  setActiveGroup: (activeGroup: string) => void;
  setShowFurigana: (showFurigana: boolean) => void;
}

// 옛 저장값에는 `tab`·`showFurigana`가 없지만 persist의 기본 merge가 얕은 병합이라 초기값이 남는다.
export const useWordbookView = create<WordbookView>()(
  persist(
    (set) => ({
      tab: "word",
      mode: "review",
      activeGroup: ALL_GROUP,
      showFurigana: true,
      setTab: (tab) => set({ tab }),
      setMode: (mode) => set({ mode }),
      setActiveGroup: (activeGroup) => set({ activeGroup }),
      setShowFurigana: (showFurigana) => set({ showFurigana }),
    }),
    { name: "wordbook-view" }
  )
);

export interface WritingOptionFlags {
  showKanjiSuggestions: boolean;
  showSimilarSentences: boolean;
  showAppliedExpressions: boolean;
  showMorePolite: boolean;
  showMoreCasual: boolean;
}

interface WritingOptions extends WritingOptionFlags {
  toggle: (key: keyof WritingOptionFlags) => void;
}

export const useWritingOptions = create<WritingOptions>()(
  persist(
    (set) => ({
      showKanjiSuggestions: true,
      showSimilarSentences: true,
      showAppliedExpressions: true,
      showMorePolite: true,
      showMoreCasual: true,
      toggle: (key) => set((s) => ({ [key]: !s[key] }) as Pick<WritingOptionFlags, typeof key>),
    }),
    { name: "writing-options" }
  )
);

interface DictionaryView {
  query: string;
  committedQuery: string | null;
  /**
   * 사전 탭에서 마지막으로 있던 자리 — 단어 상세면 그 id, 검색 목록이면 null.
   *
   * 하단 네비의 "사전"이 여기로 돌아간다. 단어를 읽다가 다른 탭에 갔다 오면 검색 목록이
   * 아니라 **보던 단어**가 다시 나온다(검색어·결과는 원래도 남아 있었지만 단어 화면만
   * 매번 사라졌다). 갱신은 Layout이 경로를 보고 한 곳에서 한다.
   */
  lastWordId: string | null;
  /**
   * 넓은 화면에서 오른쪽 상세 패널에 띄운 단어. 넓은 화면은 단어 상세 주소로 넘어가지 않으므로
   * `lastWordId`가 아니라 이게 "보던 단어"다 — 탭을 옮겼다 와도 같은 단어가 패널에 있다.
   */
  panelWordId: string | null;
  setQuery: (query: string) => void;
  setCommittedQuery: (committedQuery: string | null) => void;
  setLastWordId: (lastWordId: string | null) => void;
  setPanelWordId: (panelWordId: string | null) => void;
}

export const useDictionaryView = create<DictionaryView>((set) => ({
  query: "",
  committedQuery: null,
  lastWordId: null,
  panelWordId: null,
  setQuery: (query) => set({ query }),
  setCommittedQuery: (committedQuery) => set({ committedQuery }),
  setLastWordId: (lastWordId) => set({ lastWordId }),
  setPanelWordId: (panelWordId) => set({ panelWordId }),
}));

/** 한자 페이지의 검색어 — 메모리 전용(사전 검색어와 같은 판단: 탭 이동엔 남고 새로고침하면 비운다). */
export const useKanjiSearch = create<{ query: string; setQuery: (query: string) => void }>((set) => ({
  query: "",
  setQuery: (query) => set({ query }),
}));

/**
 * 한자 상세의 활용 단어를 몇 개까지 펼쳤는지 — 메모리 전용. 펼친 목록에서 단어 상세로 갔다 돌아와도 접혀 있지 않게
 * 하려는 것이라 마지막으로 펼친 한 글자만 기억한다(다른 글자는 접힌 채로 시작한다).
 */
export const useKanjiWordsShown = create<{
  kanji: string | null;
  count: number;
  show: (kanji: string, count: number) => void;
}>((set) => ({
  kanji: null,
  count: 0,
  show: (kanji, count) => set({ kanji, count }),
}));

interface WritingDraft {
  /** 입력창에 쓰던 문장 (첨삭 전이라도 유지한다) */
  input: string;
  /** 첨삭을 요청한 문장 — null이면 아직 결과 없음 */
  submittedText: string | null;
  /** 모델 응답 원문. 파싱은 화면에서 한다. */
  rawResponse: string;
  isLoading: boolean;
  setInput: (input: string) => void;
  startSubmission: (text: string) => void;
  setRawResponse: (rawResponse: string) => void;
  finishSubmission: () => void;
  reset: () => void;
}

export const useWritingDraft = create<WritingDraft>((set) => ({
  input: "",
  submittedText: null,
  rawResponse: "",
  isLoading: false,
  setInput: (input) => set({ input }),
  startSubmission: (text) => set({ submittedText: text, rawResponse: "", isLoading: true }),
  setRawResponse: (rawResponse) => set({ rawResponse }),
  finishSubmission: () => set({ isLoading: false }),
  reset: () => set({ input: "", submittedText: null, rawResponse: "", isLoading: false }),
}));

interface WordExamplesState {
  /**
   * 단어 id -> 그 단어로 생성해둔 예문들. 뜻이 다른 예문이 한 배열에 섞여 있고, 각 예문이
   * `senseIndex`를 들고 있어 화면에서 뜻별로 갈라 그린다.
   */
  byWordId: Record<string, WordExample[]>;
  /** 뜻에서 새로 만든 예문들을 그 단어 목록 끝에 덧붙인다. */
  addExamples: (wordId: string, examples: WordExample[]) => void;
  /**
   * 바꿔 만든 예문을 **원본 바로 뒤에** 끼워 넣는다 — 원문과 변형이 목록 위아래로 떨어져
   * 있으면 "무엇이 어떻게 복잡해졌는지"를 볼 수가 없다(그게 이 버튼의 전부다).
   */
  insertVariant: (wordId: string, sourceId: string, variant: WordExample) => void;
}

export const useWordExamples = create<WordExamplesState>((set) => ({
  byWordId: {},
  addExamples: (wordId, examples) =>
    set((s) => ({
      byWordId: { ...s.byWordId, [wordId]: [...(s.byWordId[wordId] ?? []), ...examples] },
    })),
  insertVariant: (wordId, sourceId, variant) =>
    set((s) => {
      const current = s.byWordId[wordId] ?? [];
      const at = current.findIndex((ex) => ex.id === sourceId);
      // 원본이 사라졌으면(있을 수 없지만) 끝에 붙이느니 버린다 — 맥락 없는 변형만 남는다.
      if (at < 0) return s;
      const next = [...current];
      next.splice(at + 1, 0, variant);
      return { byWordId: { ...s.byWordId, [wordId]: next } };
    }),
}));

interface ReviewSession {
  /** 이 큐가 어느 그룹의 것인지 — 그룹을 바꾸면 큐를 새로 만든다. */
  group: string;
  queue: string[];
  total: number;
  /** "그래도 더 복습하기"로 연 세트 — 때가 안 된 단어가 섞여 있다. */
  extra: boolean;
}

interface WordbookReviewState {
  session: ReviewSession | null;
  start: (group: string, queue: string[], extra?: boolean) => void;
  setQueue: (queue: string[]) => void;
}

export const useWordbookReview = create<WordbookReviewState>((set) => ({
  session: null,
  start: (group, queue, extra = false) =>
    set({ session: { group, queue, total: queue.length, extra } }),
  setQueue: (queue) => set((s) => (s.session ? { session: { ...s.session, queue } } : s)),
}));

/**
 * 단어 정원을 마지막으로 봤을 때의 성장 단계 — "방금 자란 식물"을 반짝이게 하는 데만 쓴다. **메모리 전용**이다:
 * 단계 자체는 복습 일정에서 계산하므로(lib/wordGarden.ts) 저장하면 일정과 어긋날 값이 하나 더 생길 뿐이다.
 */
export const useGardenSeen = create<{
  stages: Record<string, GardenStage>;
  see: (stages: Record<string, GardenStage>) => void;
}>((set) => ({
  stages: {},
  // 그룹을 골라 본 정원에는 일부만 있으므로 합친다.
  see: (stages) => set((s) => ({ stages: { ...s.stages, ...stages } })),
}));

interface InputScriptPrefs {
  /** 선생님 페이지 질문창 */
  teacher: InputScript;
  /** 회화 시나리오 선택 화면의 이름칸 */
  conversationName: InputScript;
  setTeacher: (script: InputScript) => void;
  setConversationName: (script: InputScript) => void;
  /** 입력창에서 Tab을 눌렀을 때. 다음 값을 화면이 계산하지 않도록 store가 뒤집는다. */
  toggleTeacher: () => void;
  toggleConversationName: () => void;
}

/**
 * 입력창 문자 모드. "설정처럼 다음에도 같은 값을 쓰고 싶은 것"이라 persist 쪽이다 —
 * 일본어로 물어보는 사람은 계속 일본어로 물어본다.
 *
 * 두 입력창의 설정을 하나로 합치지 않았다: 선생님에게는 일본어로 묻고 이름은 한글로 쓰는
 * 조합이 자연스럽다(선생님 페이지는 원래 "한국어로 묻는 수업"이다).
 */
export const useInputScriptPrefs = create<InputScriptPrefs>()(
  persist(
    (set) => ({
      teacher: "default",
      conversationName: "default",
      setTeacher: (teacher) => set({ teacher }),
      setConversationName: (conversationName) => set({ conversationName }),
      toggleTeacher: () => set((s) => ({ teacher: s.teacher === "ja" ? "default" : "ja" })),
      toggleConversationName: () =>
        set((s) => ({ conversationName: s.conversationName === "ja" ? "default" : "ja" })),
    }),
    {
      name: "input-script",
      // v0에는 "ko"/"ja"/"en" 세 값이 저장됐다. 한글·영어를 한 버튼으로 합치면서 "ko"·"en"은
      // 없는 값이 됐는데, 그대로 두면 **토글에서 아무 버튼도 선택 안 된 것처럼 보인다**
      // (어느 옵션과도 일치하지 않아서). 저장된 값을 읽는 쪽에서 조용히 넘어가지 않도록 여기서 옮긴다.
      version: 1,
      migrate: (persisted) => {
        const toScript = (value: unknown): InputScript => (value === "ja" ? "ja" : "default");
        const state = (persisted ?? {}) as Partial<Record<"teacher" | "conversationName", unknown>>;
        // 액션은 여기서 돌려주지 않아도 된다 — persist의 merge가 초기 state(액션 포함) 위에
        // 이 값만 덮어쓴다.
        return {
          teacher: toScript(state.teacher),
          conversationName: toScript(state.conversationName),
        } as InputScriptPrefs;
      },
    }
  )
);

/**
 * 선생님 인사를 오늘 이미 했는가.
 *
 * **인사는 모델이 아니라 앱이 한다.** 시스템 프롬프트에 맡기면 매 답변마다
 * "안녕하세요! 일본어 공부를 도와드릴 선생님입니다 😊"로 시작해서 금세 지겨워지는데,
 * "하루에 한 번만"은 모델이 지킬 수 있는 종류의 규칙이 아니다(이전 답변을 셀 수 없다).
 * 날짜로 판단할 수 있는 건 코드가 한다 — 표기 유지·후리가나와 같은 방침이다.
 *
 * 날짜는 gamificationStore의 스트릭과 같은 로컬 타임존 `YYYY-MM-DD` 문자열이다.
 */
interface TeacherGreeting {
  lastGreetedDate: string | null;
  /** 오늘 아직 인사하지 않았으면 true를 돌려주면서 오늘 날짜로 표시한다(한 번만 참). */
  claimGreeting: () => boolean;
}

export const useTeacherGreeting = create<TeacherGreeting>()(
  persist(
    (set, get) => ({
      lastGreetedDate: null,
      claimGreeting: () => {
        const today = localDateKey();
        if (get().lastGreetedDate === today) return false;
        set({ lastGreetedDate: today });
        return true;
      },
    }),
    { name: "teacher-greeting" }
  )
);

/**
 * 선생님 `/today`로 연 "오늘의 학습" 카드 — 연 날짜(로컬 `YYYY-MM-DD`). **메모리 전용**(새로고침하면 걷힌다).
 *
 * 예전엔 `useTeacherCommands`의 `useState`라 페이지가 언마운트되면 잊혔다 — 카드의 "자세히 보기"(오늘의 단어)나
 * 한자·단어 항목으로 갔다가 뒤로 오면 카드가 통째로 사라져 있었다. 참/거짓이 아니라 날짜를 드는 것은 자정을 넘긴
 * 탭에서 어제 연 카드가 오늘 대화 끝에 남지 않게 하려는 것이다. 질문을 하면 걷힌다(`close`).
 */
export const useTeacherTodayCard = create<{
  openedOn: string | null;
  open: (date: string) => void;
  close: () => void;
}>((set) => ({
  openedOn: null,
  open: (date) => set({ openedOn: date }),
  close: () => set({ openedOn: null }),
}));

/**
 * 앱 둘러보기(`GuidedTour`). 끝냈다는 표시와 권유 대상인지만 저장한다 — 지금 몇 번째 칸인지까지 남기면
 * 새로고침했을 때 앞뒤 설명 없이 중간 칸이 뜬다. 끝내기 전에 새로고침하면 처음부터 다시 권한다.
 *
 * 백업에는 담지 않는다 — 되돌린 기기는 XP가 이미 있어 권유 대상이 되지 않는다(`shouldOfferTour`).
 */
interface GuidedTourState {
  done: boolean;
  /** XP 0으로 앱을 본 적이 있는가 — 첫 학습 뒤에 둘러보기를 권할 사람이다. */
  eligible: boolean;
  /** 지금 보여주는 단계(`onboarding.ts`). null이면 둘러보는 중이 아니다. */
  step: number | null;
  markEligible: () => void;
  goTo: (step: number) => void;
  finish: () => void;
}

export const useGuidedTour = create<GuidedTourState>()(
  persist(
    (set) => ({
      done: false,
      eligible: false,
      step: null,
      markEligible: () => set({ eligible: true }),
      goTo: (step) => set({ step }),
      finish: () => set({ done: true, step: null }),
    }),
    { name: "guided-tour", partialize: (s) => ({ done: s.done, eligible: s.eligible }) }
  )
);

/**
 * 선생님 답변별 "연습해보기" 문제. **메모리 전용**이다 — 방금 만든 LLM 결과라 새로고침하면
 * 사라지는 편이 자연스럽다(단어 예문과 같은 기준).
 *
 * 여기 두는 이유는 시트를 닫았다 다시 열 때 **같은 문제를 다시 만들지 않으려는 것**이다.
 * 문제 만들기는 추론을 한 번 통째로 도는 일이라 Gemma/Safari에서는 수십 초가 걸린다 —
 * 실수로 바깥을 눌러 닫았다고 그걸 다시 기다리게 하면 안 된다. 푸는 도중의 진행 상황은
 * 담지 않는다(열 때마다 1번부터 다시 푼다).
 */
interface TeacherPracticeSet {
  problems: PracticeProblem[];
  /** 이 문제 묶음으로 이미 XP를 받았는가 — 다시 풀기로 무한히 쌓지 못하게. */
  xpAwarded: boolean;
}

interface TeacherPracticeState {
  byMessageId: Record<string, TeacherPracticeSet>;
  save: (messageId: string, problems: PracticeProblem[]) => void;
  /** 처음 부를 때만 true를 돌려주면서 표시한다. */
  claimXp: (messageId: string) => boolean;
}

export const useTeacherPractice = create<TeacherPracticeState>((set, get) => ({
  byMessageId: {},
  save: (messageId, problems) =>
    set((s) => ({ byMessageId: { ...s.byMessageId, [messageId]: { problems, xpAwarded: false } } })),
  claimXp: (messageId) => {
    const current = get().byMessageId[messageId];
    if (!current || current.xpAwarded) return false;
    set((s) => ({
      byMessageId: { ...s.byMessageId, [messageId]: { ...current, xpAwarded: true } },
    }));
    return true;
  },
}));

interface SentenceReviewSession {
  queue: string[];
  total: number;
  extra: boolean;
}

/**
 * 단어장 **문장 칸** 복습 큐(메모리 전용). 단어 복습(`useWordbookReview`)과 같은 이유로 여기 둔다
 * — 탭을 옮겨도 진행이 남는다. 문장에는 그룹이 없어서 세션 하나뿐이다.
 */
export const useSentenceReview = create<{
  session: SentenceReviewSession | null;
  start: (queue: string[], extra?: boolean) => void;
  setQueue: (queue: string[]) => void;
}>((set) => ({
  session: null,
  start: (queue, extra = false) => set({ session: { queue, total: queue.length, extra } }),
  setQueue: (queue) => set((s) => (s.session ? { session: { ...s.session, queue } } : s)),
}));

/**
 * 화면 모드(밝게/어둡게/시스템). 적용은 App.tsx가 theme.ts로 한다. persist 키 `appearance`는
 * index.html의 인라인 스크립트도 읽는다(첫 페인트 전에 — theme.ts 주석 참고).
 *
 * **백업에는 담지 않는다** — 폰은 어둡게, 컴퓨터는 밝게 쓰는 식으로 기기마다 다르다(`ai-engine`과
 * 같은 판단).
 */
export const useAppearance = create<{
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
}>()(
  persist(
    (set) => ({
      theme: "system",
      setTheme: (theme) => set({ theme }),
    }),
    { name: THEME_STORAGE_KEY }
  )
);

/**
 * 디버그 모드. 주소에 `?debug=1`을 붙여 켜고 `?debug=0`으로 끈다(App.tsx가 읽는다).
 * 켜져 있는 동안 선생님 페이지에서 날짜별 대화를 JSON으로 내려받을 수 있다.
 *
 * **백업에는 담지 않는다** — 기기마다 다르다(`appearance`·`ai-engine`과 같은 판단).
 */
export const useDebugMode = create<{
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
    }),
    { name: DEBUG_STORAGE_KEY }
  )
);

/** 풀다 만 진단을 이만큼 지나면 버린다 — 이어 풀면 경과 시간이 며칠로 뜨고, 그 사이 실력도 바뀐다. */
const LEVEL_TEST_RESUME_MS = 24 * 60 * 60 * 1000;

/** 저장된 진행 상태가 지금 코드가 아는 모양인지만 본다(어긋나면 처음부터 — 화면이 깨지는 것보다 낫다). */
function restorableRun(value: unknown, now: number): LevelTestRun | null {
  if (!value || typeof value !== "object") return null;
  const run = value as Partial<LevelTestRun>;
  if (typeof run.phase !== "string" || typeof run.startedAt !== "number" || !Array.isArray(run.history)) return null;
  // 판정 방식이 바뀌기 전에 풀던 진단은 상태 모양이 달라 이어 풀 수 없다. 결과 요약은 `level-test`에 남아 있다.
  if (run.version !== LEVEL_TEST_RUN_VERSION) return null;
  if (run.phase !== "result" && now - run.startedAt > LEVEL_TEST_RESUME_MS) return null;
  return value as LevelTestRun;
}

/**
 * 레벨 진단(`/level`) 진행 상태. **persist한다**(키 `level-test-session`) — 탭을 옮겨도, 새로고침해도
 * 풀던 문제·경과 시간(`startedAt`이 절대 시각이다)이 그대로다(사용자 요청 — 예전엔 메모리 전용이라
 * 새로고침 한 번에 10분 치가 날아갔다). 진행 중에 나가는 것은 막지 않고, 돌아왔을 때 페이지가
 * "이어서 풀기 / 처음부터"를 묻는다.
 * - 진행 중인 세션이라 **백업에는 담지 않는다** — 결과 요약은 `level-test`가 따로 담는다.
 * - 모양이 틀리거나 하루 넘게 묵은 미완료 진단은 불러올 때 버린다(`restorableRun`).
 */
export const useLevelTestSession = create<{
  run: LevelTestRun | null;
  profile: LevelTestProfile;
  /**
   * 결과의 "선생님 한마디". 어느 진단의 것인지(`takenAt` = run.finishedAt)와 함께 둔다 — 결과 화면에 다시
   * 들어올 때마다 모델을 또 부르지 않게. `ai`는 모델이 쓴 것, `fallback`은 코드가 쓴 것.
   */
  comment: { takenAt: number; text: string; source: "ai" | "fallback" } | null;
  setRun: (run: LevelTestRun | null) => void;
  setProfile: (profile: LevelTestProfile) => void;
  setComment: (comment: { takenAt: number; text: string; source: "ai" | "fallback" }) => void;
  reset: () => void;
}>()(
  persist(
    (set) => ({
      run: null,
      profile: { purpose: null, exam: null },
      comment: null,
      setRun: (run) => set({ run }),
      setProfile: (profile) => set({ profile }),
      setComment: (comment) => set({ comment }),
      reset: () => set({ run: null, profile: { purpose: null, exam: null }, comment: null }),
    }),
    {
      name: "level-test-session",
      partialize: ({ run, profile, comment }) => ({ run, profile, comment }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<typeof current>;
        const run = restorableRun(saved.run, Date.now());
        return {
          ...current,
          run,
          profile: saved.profile && typeof saved.profile === "object" ? saved.profile : current.profile,
          // 총평은 그 진단의 것일 때만 남긴다.
          comment: run && saved.comment?.takenAt === run.finishedAt ? saved.comment : null,
        };
      },
    }
  )
);

/**
 * 업데이트 내역(`/changelog`)을 마지막으로 연 시점의 최신 내역 날짜. 헤더·링크의 빨간 「N」을 끄는 데만 쓴다
 * (`lib/changelog.ts`의 `hasUnseenUpdate`). **백업에는 담지 않는다** — 다른 기기에서 읽었다고 이 기기의
 * 표시까지 끌 이유가 없다.
 */
export const useChangelogSeen = create<{
  seenDate: string | null;
  markSeen: (date: string) => void;
}>()(
  persist(
    (set) => ({
      seenDate: null,
      markSeen: (date) => set({ seenDate: date }),
    }),
    { name: "changelog-seen" }
  )
);
