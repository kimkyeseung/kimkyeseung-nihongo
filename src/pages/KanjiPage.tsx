import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router-dom";
import { getKanjiByLevel, getKanjiEntry, kanjiList } from "../lib/kanji";
import { searchKanji, type KoreanKanjiMeanings } from "../lib/kanjiSearch";
import { shortKoreanLabel } from "../lib/kanjiHun";
import koreanMeanings from "../data/kanji-ko-meanings.json";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { useShallow } from "zustand/react/shallow";
import { useKanjiSearch, useKanjiView } from "../stores/pageStateStore";
import {
  kanjiViewSearch,
  parseKanjiViewParams,
  sameKanjiView,
  type KanjiFilter,
  type KanjiViewParams,
} from "../lib/kanjiViewParams";
import KanjiDetailSheet, { KanjiDetail, type KanjiSheetNav } from "../components/KanjiDetailSheet";
import { KanjiLabelFilterBar, LabelManagerSheet, LabelMarks, LabelQuickPicker } from "../components/KanjiLabels";
import { useLongPress } from "../hooks/useLongPress";
import { useKanjiLabelStore } from "../stores/kanjiLabelStore";
import { filterByLabel, filteredNavWindow, labelName, labelStyle, type KanjiLabelId } from "../lib/kanjiLabels";
import KanjiQuizSheet from "../components/KanjiQuizSheet";
import RadicalDetail from "../components/RadicalDetail";
import type { KanjiEntry } from "../types/kanji";
import LoadingMascot from "../components/LoadingMascot";
import SegmentedTabs from "../components/SegmentedTabs";
import { useMediaQuery, WIDE_SCREEN_QUERY } from "../hooks/useMediaQuery";
import { useSeoHead } from "../hooks/useSeoHead";
import { kanjiPagePath, kanjiPageTitle, levelHubPath, levelHubTitle } from "../lib/kanjiSeo";
import { JLPT_LEVELS, type JlptLevel } from "../types/jlpt";

/** 급수 탭의 "모든 급수"(라벨 필터가 켜졌을 때만 보인다). */
const ALL_LEVELS = "all-levels";

function KanjiPage() {
  const byKanji = useKanjiLabelStore((s) => s.byKanji);
  const labelNames = useKanjiLabelStore((s) => s.names);
  const [labelsOpen, setLabelsOpen] = useState(false);
  // 격자 칸을 길게 누르면(데스크톱은 오른쪽 클릭) 그 자리에서 라벨을 붙인다 — 상세를 열지 않고 훑으며 정리하는 길.
  const [quickLabel, setQuickLabel] = useState<{ kanji: string; anchor: DOMRect } | null>(null);
  const closeQuickLabel = useCallback(() => setQuickLabel(null), []);
  const longPress = useLongPress<string>((kanji, el) => setQuickLabel({ kanji, anchor: el.getBoundingClientRect() }));
  // 열린 한자 상세는 주소(`?k=水`)에 싣는다. 예전엔 로컬 state라 **휴대폰의 뒤로가기가 시트가 아니라
  // 한자 페이지 자체를 닫았다.** 열 때 기록을 하나 쌓고(push) 닫을 때 그걸 되돌리므로, 뒤로가기는
  // 시트만 닫고 목록에 남는다. 스와이프로 옆 글자로 갈 때는 replace — 몇 글자를 넘겨 봤든 뒤로가기
  // 한 번이면 목록이다.
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  // 페이지 전환 애니메이션 동안 떠나는 이 페이지도 **다음 페이지의 주소**를 본다. 주소를 고치는 effect는 이 값으로
  // 막을 것 — 안 막으면 오십음도로 뒤로 가는 순간 그 주소에 `?lv=N5`를 채워 넣었다(실제로 그랬다).
  const onKanjiPage = location.pathname === "/kanji";
  const selectedChar = searchParams.get("k");
  const selected = useMemo(
    () => (selectedChar ? (getKanjiEntry(selectedChar) ?? null) : null),
    [selectedChar]
  );
  // 우리가 쌓은 기록이 몇 칸인지 표시해 둔다(`kanjiSheet`) — 목록에서 열면 1, 시트 안에서 비슷한 한자로
  // 건너갈 때마다 +1. 뒤로가기는 한 칸씩(앞 글자로) 돌아가고, ×는 그 칸 수만큼 한 번에 되돌려 목록으로 간다.
  // 0이면(주소를 직접 열었거나 새로고침) 되돌릴 기록이 없어서 navigate(-n)을 부르면 앱 밖으로 나간다.
  const rawDepth = (location.state as { kanjiSheet?: unknown } | null)?.kanjiSheet;
  const sheetDepth = typeof rawDepth === "number" ? rawDepth : rawDepth === true ? 1 : 0;

  // **필터(급수·학습 상태·라벨·모든 급수)도 주소에 싣는다**(`?lv=N4&st=unlearned&lb=red&all=1`, 사용자 요청) —
  // 바꿀 때마다 기록을 한 칸 쌓아서 뒤로가기가 이전 필터로 돌아간다. 주소가 기준이고 저장값(`kanji-view`)은
  // "다음에 들어올 때의 기본값"으로만 따라간다. 주소에 필터가 없으면(하단 네비·`/kanji?k=水` 링크) 아래 effect가
  // 저장값을 그 자리에 채워 넣는다(replace) — 안 채우면 그 칸으로 돌아왔을 때 이미 바뀐 저장값을 읽어 뒤로가기가
  // 이전 필터로 안 돌아간다.
  const storedView = useKanjiView(
    useShallow((s) => ({
      level: s.level,
      filter: s.filter,
      labelFilter: s.labelFilter,
      labelAllLevels: s.labelAllLevels,
    }))
  );
  const setStoredView = useKanjiView((s) => s.setView);
  const urlView = useMemo(() => parseKanjiViewParams(searchParams), [searchParams]);
  const view: KanjiViewParams = urlView ?? storedView;
  const { level, filter, labelFilter } = view;
  // 라벨 필터가 켜져 있고 "모든 급수"를 고른 상태 — 격자가 급수를 가로지른다.
  const scopeAll = labelFilter !== null && view.labelAllLevels;

  useEffect(() => {
    if (urlView || !onKanjiPage) return;
    // 열린 한자·기록 표시(kanjiSheet)는 그대로 두고 필터만 채운다.
    navigate(
      { search: `?${kanjiViewSearch(useKanjiView.getState(), searchParams.get("k"))}` },
      { replace: true, state: location.state }
    );
  }, [urlView, onKanjiPage, searchParams, navigate, location.state]);

  useEffect(() => {
    if (onKanjiPage && urlView && !sameKanjiView(urlView, useKanjiView.getState())) setStoredView(urlView);
  }, [onKanjiPage, urlView, setStoredView]);

  /** 필터를 바꾼다 — 기록을 한 칸 쌓는다. `k`는 넘긴 값만 남긴다(없으면 열린 한자를 닫는다). */
  function changeView(patch: Partial<KanjiViewParams>, k: string | null = null) {
    const next = { ...view, ...patch };
    if (sameKanjiView(next, view) && k === selectedChar) return;
    // 필터를 고르는 건 검색을 끝내는 것이다(검색 중엔 필터 줄이 숨어 있다 — 시트의 "이 라벨 한자 보기"가 여기로 온다).
    useKanjiSearch.getState().setQuery("");
    navigate({ search: `?${kanjiViewSearch(next, k)}` });
  }

  /** 지금 필터는 그대로 두고 열린 한자만 바꾼 주소. */
  const withKanji = (k: string | null) => kanjiViewSearch(view, k);

  // **넓은 화면(lg 이상)은 "격자 + 상세 패널" 2단이다**(오십음도와 같은 틀). 모바일 화면을 그대로
  // 늘리면 6열 격자의 칸 하나가 150px 넘게 커져 N5 80자도 화면 서너 개를 스크롤해야 했고, 상세는
  // 모달이라 한 글자 보고 닫고 또 여는 일의 반복이었다. 패널은 모달이 아니라서 격자를 보면서 연달아
  // 눌러 볼 수 있고 ←/→로 넘긴다. 좁은 화면은 예전 그대로다.
  const isWide = useMediaQuery(WIDE_SCREEN_QUERY);

  // **검색**(글자·읽기·뜻·한자음·빈도 순위·획수 — `kanjiSearch.ts`). 검색어가 있으면 격자는 급수·라벨·학습 상태
  // 필터를 넘어 모든 급수에서 찾은 결과를 보여주고, 이전·다음도 그 결과 안에서 넘긴다.
  const searchQuery = useKanjiSearch((s) => s.query);
  const setSearchQuery = useKanjiSearch((s) => s.setQuery);
  const searchResults = useMemo(
    () =>
      searchQuery.trim() ? searchKanji(searchQuery, kanjiList, koreanMeanings as KoreanKanjiMeanings) : null,
    [searchQuery]
  );
  const searching = searchResults !== null;

  // **검색 결과는 방문 기록 한 칸이다**(사용자 요청 — 결과가 떠 있을 때 뒤로가기는 앱을 벗어나지 말고 검색 전 한자
  // 페이지로 돌아가야 한다). 검색어는 주소가 아니라 메모리(`useKanjiSearch`)라, 치기 시작할 때 같은 주소에
  // `state.kanjiSearch` 표시를 단 칸을 쌓는다(사전의 DRAFT_STATE와 같은 방식). 결과에서 여는 시트·패널 칸에도
  // 표시를 이어 단다 — 뒤로가기로 표시가 없는 칸에 도착하면(POP) 검색을 비운다.
  const inSearchEntry = Boolean((location.state as { kanjiSearch?: unknown } | null)?.kanjiSearch);
  const searchState = (extra: Record<string, unknown> | null = null) =>
    searching ? { ...extra, kanjiSearch: true } : extra;

  const handledSearchKey = useRef<string | null>(null);
  useEffect(() => {
    // 칸마다 한 번만 — StrictMode의 두 번 실행에 칸이 두 번 쌓이지 않게.
    // 주소에 필터가 아직 없으면 위 effect가 먼저 채운다(replace) — 그 전에 쌓으면 둘이 엇갈려 표시가 사라진다.
    if (!onKanjiPage || !urlView || handledSearchKey.current === location.key) return;
    handledSearchKey.current = location.key;
    if (inSearchEntry || !useKanjiSearch.getState().query.trim()) return;
    if (navigationType === "POP") {
      useKanjiSearch.getState().setQuery("");
    } else {
      // PUSH, 또는 들어오자마자 필터를 채운 REPLACE.
      // 탭·링크로 들어왔는데 남은 검색이 있다 — 그 밑에 검색 전 페이지가 있도록 칸을 하나 쌓는다.
      navigate(
        { search: location.search },
        { state: { ...(location.state as Record<string, unknown> | null), kanjiSearch: true } }
      );
    }
  }, [onKanjiPage, urlView, location.key, location.search, location.state, inSearchEntry, navigationType, navigate]);

  function changeSearch(next: string) {
    const had = searchQuery.trim() !== "";
    const has = next.trim() !== "";
    setSearchQuery(next);
    if (!had && has && !inSearchEntry) {
      navigate(
        { search: location.search },
        { state: { ...(location.state as Record<string, unknown> | null), kanjiSearch: true } }
      );
    } else if (had && !has && inSearchEntry) {
      // 지우면 쌓았던 칸을 되돌린다 — 안 그러면 뒤로가기 한 번이 아무 일도 안 하는 칸이 남는다.
      navigate(-1);
    }
  }

  function openKanji(k: KanjiEntry) {
    // 패널은 열고 닫는 게 아니라 고르는 것이다 — 기록을 쌓으면 뒤로가기가 고른 글자들을 한 칸씩 되감는다.
    if (isWide) setSearchParams(withKanji(k.kanji), { replace: true, state: searchState() });
    else setSearchParams(withKanji(k.kanji), { state: searchState({ kanjiSheet: 1 }) });
  }

  function closeKanji() {
    if (sheetDepth > 0) navigate(-sheetDepth);
    else setSearchParams(withKanji(null), { replace: true });
  }

  function handleLevel(key: JlptLevel | typeof ALL_LEVELS) {
    // 넓은 화면의 패널은 "모든 급수"로 넓힐 때만 그대로 두고, 급수를 바꾸면 그 급수의 글자로 옮긴다(아래 panelEntry).
    if (key === ALL_LEVELS) changeView({ labelAllLevels: true }, isWide ? selectedChar : null);
    else changeView({ level: key, labelAllLevels: false });
  }

  // 다른 급수의 글자를 주소로 직접 연 경우(넓은 화면) — 격자를 그 급수로 맞춘다. 안 그러면 패널과
  // 격자가 서로 다른 급수를 보여준다. **글자가 바뀔 때만** 맞춘다 — level까지 지켜보면, 급수 탭을 누른
  // 순간(level은 바뀌었는데 주소의 글자는 아직 옛 급수인 한 렌더)에 옛 급수로 도로 되돌린다(실제로 그랬다).
  const syncedChar = useRef<string | null>(null);
  useEffect(() => {
    if (!onKanjiPage || !isWide || !selected || syncedChar.current === selected.kanji) return;
    syncedChar.current = selected.kanji;
    // 검색 결과는 급수를 가로지른다 — 결과를 누를 때마다 급수 탭이 따라 바뀌면 검색을 지웠을 때 엉뚱한 급수가 남는다.
    if (useKanjiSearch.getState().query.trim()) return;
    // 주소가 기준이다 — 이 한 칸의 급수만 고친다(replace). 주소에 필터가 아직 없으면 채우는 effect가 먼저 돈다.
    const params = new URLSearchParams(window.location.search);
    const current = parseKanjiViewParams(params) ?? useKanjiView.getState();
    // "모든 급수"를 보는 중이면 격자가 이미 그 글자를 품고 있다.
    if (current.labelFilter && current.labelAllLevels) return;
    if (selected.jlptLevel === current.level) return;
    navigate(
      { search: `?${kanjiViewSearch({ ...current, level: selected.jlptLevel }, params.get("k"))}` },
      { replace: true, state: window.history.state?.usr ?? null }
    );
  }, [onKanjiPage, isWide, selected, navigate]);

  // 테스트를 열 때마다 문제를 새로 섞고 싶어서, "테스트" 버튼을 누를 때마다
  // quizSessionId를 올려 KanjiQuizSheet 내부 컴포넌트를 리마운트시키는 트리거로 쓴다.
  const [quizSessionId, setQuizSessionId] = useState(0);
  const [quizPool, setQuizPool] = useState<KanjiEntry[] | null>(null);
  const learned = useKanjiProgressStore((s) => s.learned);
  const learnedSet = useMemo(() => new Set(learned), [learned]);

  const levelKanji = useMemo(() => getKanjiByLevel(level), [level]);
  // 탭 제목·canonical을 검색엔진용 정적 페이지(`/kanji/水`·`/kanji/jlpt-n5`)와 같게 — 구글은 JS를 돌린 뒤의 제목을
  // 쓴다(useSeoHead 주석). 떠나는 중에는(다음 페이지 주소를 보고 있다) 건드리지 않는다.
  useSeoHead(
    onKanjiPage ? (selected ? kanjiPageTitle(selected) : levelHubTitle(level, levelKanji.length)) : null,
    onKanjiPage ? (selected ? kanjiPagePath(selected.kanji) : levelHubPath(level)) : null
  );
  // 라벨 필터를 적용한 범위(급수 하나, 또는 모든 급수). 진도·테스트·학습 상태 필터가 전부 이걸 기준으로 센다.
  const scopeKanji = useMemo(() => {
    if (!labelFilter) return levelKanji;
    const base = scopeAll ? JLPT_LEVELS.flatMap((lv) => getKanjiByLevel(lv)) : levelKanji;
    return filterByLabel(base, byKanji, labelFilter);
  }, [labelFilter, scopeAll, levelKanji, byKanji]);
  const unlearnedKanji = useMemo(
    () => scopeKanji.filter((k) => !learnedSet.has(k.kanji)),
    [scopeKanji, learnedSet]
  );
  const learnedCount = scopeKanji.length - unlearnedKanji.length;

  const activeFilter: KanjiFilter = filter;
  // 넘기기의 기준 목록이기도 해서 memo로 묶는다(아래 navMemo가 참조로 비교한다).
  const visibleKanji = useMemo(
    () =>
      searchResults
        ? searchResults
        : activeFilter === "unlearned"
        ? unlearnedKanji
        : activeFilter === "learned"
          ? scopeKanji.filter((k) => learnedSet.has(k.kanji))
          : scopeKanji,
    [searchResults, activeFilter, unlearnedKanji, scopeKanji, learnedSet]
  );

  // 패널은 비어 있으면 안 된다. 고른 글자가 없으면 지금 격자의 첫 글자를 보여준다.
  // 고른 글자가 필터에서 빠져도(미완료만 보다가 학습 완료로 표시, 라벨을 뗌) 그대로 둔다 — 보던 글자가 사라지면 안 된다.
  const panelEntry =
    selected && (searching || scopeAll || selected.jlptLevel === level)
      ? selected
      : (visibleKanji[0] ?? levelKanji[0] ?? null);
  const shownEntry = isWide ? panelEntry : selected;
  // 주소의 글자가 앱 한자가 아니면 부수다(아니면 RadicalDetail이 "정보가 없어요"를 보여준다).
  const panelRadical = selectedChar && !selected ? selectedChar : null;

  // **필터가 걸려 있으면 이전·다음은 격자에 보이는 목록 그대로 넘긴다**(사용자 요청 — 라벨·학습 상태 필터 둘 다).
  // 보는 중에 그 글자가 목록에서 빠지면(라벨을 뗐다) 빠지기 전 목록의 자리로 옆 글자를 잡는다 — 그래서 "그 글자가
  // 들어 있던 마지막 목록"을 기억해 둔다(렌더 중 파생 state). 필터 밖의 글자(관계 칩·주소로 엶)는 예전처럼 급수 전체.
  const filtering = searching || labelFilter !== null || activeFilter !== "all";
  const [navMemo, setNavMemo] = useState<{ char: string; list: KanjiEntry[] } | null>(null);
  if (
    filtering &&
    shownEntry &&
    visibleKanji.some((k) => k.kanji === shownEntry.kanji) &&
    (navMemo?.char !== shownEntry.kanji || navMemo.list !== visibleKanji)
  ) {
    setNavMemo({ char: shownEntry.kanji, list: visibleKanji });
  }
  const filteredWindow =
    filtering && shownEntry
      ? filteredNavWindow(
          visibleKanji,
          shownEntry.kanji,
          navMemo?.char === shownEntry.kanji ? navMemo.list : undefined
        )
      : null;

  const siblings = useMemo(() => (shownEntry ? getKanjiByLevel(shownEntry.jlptLevel) : []), [shownEntry]);
  const selectedIndex = shownEntry ? siblings.findIndex((k) => k.kanji === shownEntry.kanji) : -1;

  // 비슷한 한자·부품 칩으로 건너가기. **옆 글자 넘기기(replace)와 달리 기록을 쌓는다** — 예전엔 replace라
  // 同 → 向으로 건너간 뒤 뒤로가기를 누르면 同이 아니라 한자 목록으로 떨어졌다(실제로 보고받았다). 넘기기는
  // "목록을 훑는 것"이지만 건너가기는 다른 글자를 찾아가는 것이다. 넓은 화면도 같다(뒤로가기가 앞 글자 패널로).
  // 다른 급수의 글자면 넓은 화면은 위 effect가 격자 급수를 맞춘다.
  // 부수(亻·艹…)도 같은 `?k=`로 연다 — 앱 한자가 아니면 시트·패널이 부수 상세를 그린다.
  function jumpToKanji(char: string) {
    setSearchParams(withKanji(char), { state: searchState(isWide ? null : { kanjiSheet: sheetDepth + 1 }) });
  }

  function moveTo(next: KanjiEntry) {
    setSearchParams(withKanji(next.kanji), { replace: true, state: location.state });
  }

  function navFrom(
    prev: KanjiEntry | undefined,
    next: KanjiEntry | undefined,
    position: string,
    scopeMark?: string
  ): KanjiSheetNav {
    return {
      position,
      onPrev: prev ? () => moveTo(prev) : undefined,
      onNext: next ? () => moveTo(next) : undefined,
      prev,
      next,
      scopeMark,
    };
  }

  const nav: KanjiSheetNav | undefined = filteredWindow
    ? navFrom(
        filteredWindow.prev,
        filteredWindow.next,
        `${filteredWindow.index >= 0 ? filteredWindow.index + 1 : "–"} / ${filteredWindow.total}${
          searching ? " 🔍" : labelFilter ? ` ${labelStyle(labelFilter).shape}` : ""
        }`,
        searching ? "🔍" : labelFilter ? labelStyle(labelFilter).shape : undefined
      )
    : selectedIndex >= 0
      ? navFrom(siblings[selectedIndex - 1], siblings[selectedIndex + 1], `${selectedIndex + 1} / ${siblings.length}`)
      : undefined;

  const labelActions = {
    onFilterLabel: (id: KanjiLabelId) => {
      // 좁은 화면은 시트를 닫고 그 라벨의 목록을 보여준다(뒤로가기는 시트로 돌아온다). 넓은 화면은 패널이 그대로 남는다.
      changeView({ labelFilter: id, labelAllLevels: true }, isWide ? selectedChar : null);
    },
    onManageLabels: () => setLabelsOpen(true),
  };

  function handleStartQuiz() {
    setQuizSessionId((id) => id + 1);
    setQuizPool(unlearnedKanji);
  }

  const quizButton = (className: string) => (
    <button
      onClick={handleStartQuiz}
      disabled={unlearnedKanji.length === 0}
      className={`btn-press rounded-2xl bg-info font-bold text-white disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none ${className}`}
      style={{ "--btn-shadow": "#1290c7" } as React.CSSProperties}
    >
      ✏️ 미완료 한자 테스트
    </button>
  );

  const levelTabs = (
    // 급수 5칸은 375px에 겨우 들어간다(재보면 딱 맞다) — 글자가 길어지거나 화면이 더
    // 좁아지면 바로 넘치므로 scrollable을 유지한다.
    // 라벨 필터가 켜지면 맨 앞에 "모든 급수"가 생긴다(라벨은 급수를 가로지르는 모음이다).
    <SegmentedTabs<JlptLevel | typeof ALL_LEVELS>
      className={isWide ? "" : "mt-4"}
      scrollable
      options={[
        ...(labelFilter ? [{ key: ALL_LEVELS, label: "모든 급수" } as const] : []),
        ...JLPT_LEVELS.map((lv) => ({ key: lv, label: lv })),
      ]}
      value={scopeAll ? ALL_LEVELS : level}
      onChange={handleLevel}
    />
  );

  // 학습 상태 필터(전체/미완료/학습 완료). 좁은 화면은 라벨 줄 아래 한 줄을 통째로 쓴다 — 테스트 버튼과
  // 한 줄에 두면 375px에서 숫자 힌트가 잘린다.
  const statusTabs = (className: string) => (
    <SegmentedTabs<KanjiFilter>
      fill
      className={className}
      options={[
        { key: "all", label: "전체", hint: String(scopeKanji.length) },
        { key: "unlearned", label: "미완료", hint: String(unlearnedKanji.length) },
        { key: "learned", label: "학습 완료", hint: String(learnedCount) },
      ]}
      value={filter}
      onChange={(f) => changeView({ filter: f }, isWide ? selectedChar : null)}
    />
  );

  const labelBar = (
    <KanjiLabelFilterBar
      className="mt-3"
      value={labelFilter}
      onChange={(id) => changeView({ labelFilter: id, labelAllLevels: true }, isWide ? selectedChar : null)}
      onManage={() => setLabelsOpen(true)}
    />
  );
  const searchBox = (
    <div className={isWide ? "" : "mt-3"}>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400">
          🔍
        </span>
        <input
          // type="search"면 브라우저가 지우기 버튼을 하나 더 그린다(아래 ✕와 둘이 된다).
          type="text"
          value={searchQuery}
          onChange={(e) => changeSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") changeSearch("");
          }}
          placeholder="한자·읽기·뜻·번호 (国, コク, 나라, 3)"
          aria-label="한자 검색"
          enterKeyHint="search"
          className="font-mixed w-full rounded-2xl border-2 border-gray-100 bg-white py-2.5 pr-10 pl-10 outline-none focus:border-primary"
        />
        {searchQuery && (
          <button
            onClick={() => changeSearch("")}
            aria-label="검색어 지우기"
            className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100"
          >
            ✕
          </button>
        )}
      </div>
      {searching && (
        <p className="mt-2 text-sm text-gray-500">
          모든 급수에서 <span className="text-primary">{searchResults.length}</span>자 찾았어요
          {/^\s*[#＃]?[0-9０-９]+\s*(번|위)?\s*$/.test(searchQuery) && " · 번호는 사용 빈도 순위예요"}
        </p>
      )}
    </div>
  );

  const scopeName = scopeAll ? "모든 급수" : level;
  const labelTitle = labelFilter ? `${labelStyle(labelFilter).shape} ${labelName(labelFilter, labelNames)}` : null;

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:px-8">
      {isWide ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl text-primary">漢 한자 공부</h2>
          {levelTabs}
        </div>
      ) : (
        <>
          <h2 className="text-xl text-primary">漢 한자 공부</h2>
          {searchBox}
          {!searching && (
            <>
              {levelTabs}
              {labelBar}
              {statusTabs("mt-3")}
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-sm text-gray-400">
                  {learnedCount} / {scopeKanji.length}자 학습 완료
                </p>
                {quizButton("px-4 py-1.5 text-sm")}
              </div>
            </>
          )}
        </>
      )}

      <div className="lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10">
        <div className="min-w-0">
          {/* 진도·테스트는 격자 위 도구줄에 둔다. 패널 아래 카드로 두었더니 900px 창에서 상세 카드가
              절반 높이로 줄어 음독·훈독부터 스크롤해야 했다 — 패널은 상세 하나만 담는다. */}
          {isWide && searchBox}
          {isWide && !searching && (
            <>
              {labelBar}
              {/* 넓은 화면이라도 lg 초입(1024px)에는 격자 칸이 330px 남짓이라, 테스트 버튼과 한 줄이면 세 칸이
                  150px로 눌려 글자가 세로로 접혔다(실제로 그랬다). 탭에 최소 폭을 주고 자리가 모자라면 버튼이
                  아래 줄로 내려간다. */}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {statusTabs("min-w-72 flex-1")}
                {quizButton("shrink-0 px-5 py-2 text-sm")}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${scopeKanji.length ? (learnedCount / scopeKanji.length) * 100 : 0}%` }}
                  />
                </div>
                <p className="shrink-0 text-sm text-gray-500">
                  {scopeName}
                  {labelTitle && ` · ${labelTitle}`} <span className="text-primary">{learnedCount}</span> /{" "}
                  {scopeKanji.length}자 학습 완료
                </p>
              </div>
            </>
          )}

          {visibleKanji.length === 0 ? (
            searching ? (
              <div className="mt-10 text-center text-gray-400">
                <p>찾는 한자가 없어요.</p>
                <p className="mt-1 text-xs">한자(国)·읽기(コク, くに)·뜻(나라, country)·한자음(국)·번호(3)·획수(8획)로 찾을 수 있어요.</p>
              </div>
            ) : labelFilter && scopeKanji.length === 0 ? (
              <div className="mt-10 text-center text-gray-400">
                <p>
                  {scopeAll
                    ? `아직 ${labelTitle} 라벨을 붙인 한자가 없어요.`
                    : `${level}에는 ${labelTitle} 라벨을 붙인 한자가 없어요.`}
                </p>
                {scopeAll ? (
                  <p className="mt-1 text-xs">한자 상세에서 라벨을 붙일 수 있어요.</p>
                ) : (
                  <button
                    onClick={() => handleLevel(ALL_LEVELS)}
                    className="mt-3 rounded-full border-2 border-gray-100 bg-white px-4 py-1.5 text-sm text-info"
                  >
                    모든 급수 보기
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-10 text-center text-gray-400">
                {activeFilter === "unlearned"
                  ? labelFilter
                    ? "🎉 이 라벨의 한자를 전부 익혔어요!"
                    : "🎉 이 급수의 한자를 전부 익혔어요!"
                  : "아직 학습 완료한 한자가 없어요."}
              </p>
            )
          ) : (
            // 넓은 화면은 칸을 작게(약 80px) 많이 — 글자를 훑어보는 격자이고, 크게 보는 건 패널이 한다.
            <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] lg:gap-2.5">
              {visibleKanji.map((k) => {
                const isLearned = learnedSet.has(k.kanji);
                const isActive = isWide && panelEntry?.kanji === k.kanji;
                return (
                  <motion.button
                    key={k.kanji}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => openKanji(k)}
                    {...longPress(k.kanji)}
                    aria-label={`${k.kanji} 자세히 보기`}
                    aria-pressed={isWide ? isActive : undefined}
                    // 길게 누를 때 글자 선택·iOS 미리보기가 뜨지 않게(useLongPress 주석).
                    style={{ WebkitTouchCallout: "none" }}
                    className={`relative flex aspect-square select-none flex-col items-center justify-center rounded-2xl border-2 shadow-sm ${
                      isActive
                        ? "border-primary bg-primary/5"
                        : `bg-white lg:hover:border-primary/40 ${isLearned ? "border-primary/40" : "border-gray-100"}`
                    }`}
                  >
                    {isLearned && (
                      <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-white">
                        ✓
                      </span>
                    )}
                    <LabelMarks kanji={k.kanji} />
                    <span className="font-ja text-3xl leading-none">{k.kanji}</span>
                    {/* 넓은 화면은 훈음(없으면 한국 한자음)을 같이 — 훑어보며 아는 글자를 가려낼 단서다. */}
                    {(isWide || searching) && shortKoreanLabel(k) && (
                      <span className="mt-1 max-w-full truncate px-1 text-[11px] text-gray-400">{shortKoreanLabel(k)}</span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        {/* 격자가 길어도 패널은 따라 내려온다(스크롤 컨테이너는 Layout의 <main>). 높이는 오십음도
            패널과 같은 계산으로 묶고(맨 위일 때 패널 위의 제목 줄까지 빼서 바닥이 안 잘리게), 넘치면
            상세 카드 안에서 스크롤한다. */}
        {isWide && (panelRadical || panelEntry) && (
          <aside className="sticky top-6 flex max-h-[calc(var(--app-height,100svh)-11.5rem)] flex-col">
            <div className="min-h-0 overflow-y-auto rounded-3xl border-2 border-primary/10 bg-white p-6 shadow-sm">
              {panelRadical ? (
                <Suspense fallback={<LoadingMascot />}>
                  <RadicalDetail char={panelRadical} onSelect={jumpToKanji} />
                </Suspense>
              ) : (
                panelEntry && (
                  <KanjiDetail
                    entry={panelEntry}
                    nav={nav}
                    strokeSize={200}
                    onSelectChar={jumpToKanji}
                    labelActions={labelActions}
                  />
                )
              )}
            </div>
            <p className="mt-2 shrink-0 text-center text-xs text-gray-400">← → 키로 옆 글자를 넘겨 볼 수 있어요</p>
          </aside>
        )}
      </div>

      {/* 넓은 화면에서는 패널이 대신하므로 시트를 띄우지 않는다. */}
      <KanjiDetailSheet
        char={isWide ? null : selectedChar}
        onClose={closeKanji}
        // 활용 단어로 갈 때는 시트를 닫지 않는다 — 닫기(navigate(-1))와 단어 상세로 가는 push가
        // 겹치면 뒤로가기가 먼저 처리되어 엉뚱한 곳에 떨어진다. 이대로 두면 단어 상세에서 뒤로가기로
        // 보던 한자 상세에 돌아온다.
        onLeave={() => {}}
        nav={nav}
        onSelectChar={jumpToKanji}
        labelActions={labelActions}
      />
      <LabelManagerSheet open={labelsOpen} onClose={() => setLabelsOpen(false)} />
      <LabelQuickPicker
        kanji={quickLabel?.kanji ?? null}
        level={quickLabel ? getKanjiEntry(quickLabel.kanji)?.jlptLevel : null}
        anchor={quickLabel?.anchor ?? null}
        onClose={closeQuickLabel}
      />
      <KanjiQuizSheet key={quizSessionId} pool={quizPool} onClose={() => setQuizPool(null)} />
    </div>
  );
}

export default KanjiPage;
