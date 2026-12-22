import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router-dom";
import { bind, unbind } from "wanakana";
import { searchDictionary, displayMeaning, levelLabel, findWordById } from "../lib/dictionary";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useRecentSearchesStore } from "../stores/recentSearchesStore";
import { useDictionaryView } from "../stores/pageStateStore";
import { useWordLink } from "../hooks/useWordLink";
import JapaneseSuggestionList from "../components/JapaneseSuggestionList";
import KanjiChips from "../components/KanjiChips";
import { kanjiInText } from "../lib/kanji";
import { headwordDisplay } from "../lib/headwordDisplay";
import AdSlot from "../components/AdSlot";
import { AD_SLOTS } from "../lib/ads";
import { useMediaQuery, WIDE_SCREEN_QUERY } from "../hooks/useMediaQuery";
import { dictionaryPath } from "../lib/wordLink";
import { WordDetail } from "./WordDetailPage";
import type { WordEntry } from "../types/dictionary";

const AD_AFTER_RESULT = 5;

/** 검색하기 전에 치던 글자의 기록 칸 표시(주소는 `/dictionary` 그대로). */
const DRAFT_STATE = { dictionaryDraft: true };

function ResultRow({ entry, onClick }: { entry: WordEntry; onClick: () => void }) {
  const hw = headwordDisplay(entry);
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-2xl border-2 border-gray-100 bg-white px-4 py-3 text-left shadow-sm"
    >
      <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
        {levelLabel(entry.jlptLevel)}
      </span>
      <span className="shrink-0 whitespace-nowrap font-ja text-lg">{hw.main}</span>
      {hw.sub && <span className="min-w-0 truncate font-ja text-sm text-gray-400">{hw.sub}</span>}
      <span className="ml-auto min-w-0 flex-1 truncate text-right text-sm text-gray-500">
        {displayMeaning(entry)}
      </span>
    </button>
  );
}

/**
 * 넓은 화면의 왼쪽 목록 한 줄. 목록 칸이 좁아(약 24rem) 한 줄에 단어·읽기·뜻을 다 늘어놓으면 뜻이
 * 잘리므로, 뜻을 단어 아래 줄로 내린다. 고른 단어는 테두리로 표시한다.
 */
function CompactResultRow({
  entry,
  active,
  onClick,
}: {
  entry: WordEntry;
  active: boolean;
  onClick: () => void;
}) {
  const hw = headwordDisplay(entry);
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`w-full rounded-2xl border-2 px-3 py-2 text-left shadow-sm ${
        active ? "border-primary bg-primary/5" : "border-gray-100 bg-white hover:border-primary/40"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
          {levelLabel(entry.jlptLevel)}
        </span>
        <span className="shrink-0 whitespace-nowrap font-ja text-lg">{hw.main}</span>
        {hw.sub && <span className="min-w-0 truncate font-ja text-sm text-gray-400">{hw.sub}</span>}
      </div>
      <p className="mt-0.5 truncate text-sm text-gray-500">{displayMeaning(entry)}</p>
    </button>
  );
}

function DictionaryPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const wordLink = useWordLink();

  // 검색어와 검색 결과는 탭을 옮겼다 돌아와도 그대로다(pageStateStore 주석 참고).
  const query = useDictionaryView((s) => s.query);
  const setQuery = useDictionaryView((s) => s.setQuery);
  const committedQuery = useDictionaryView((s) => s.committedQuery);
  const setCommittedQuery = useDictionaryView((s) => s.setCommittedQuery);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const recent = useRecentSearchesStore((s) => s.recent);
  const addRecent = useRecentSearchesStore((s) => s.add);
  const clearRecent = useRecentSearchesStore((s) => s.clear);
  // 사전에서 사라진 id(데이터를 다시 만들었다)는 검색어로만 보여 준다.
  const recentItems = useMemo(
    () => recent.map((item) => ({ item, entry: item.wordId ? findWordById(item.wordId) : undefined })),
    [recent]
  );

  // 로마자 입력 시 실시간으로 히라가나로 변환 (예: nihongo -> にほんご).
  // WanaKana가 값을 직접 바꾼 뒤 발생시키는 input 이벤트는 React의 합성 onChange가
  // (IME 조합 관련 내부 처리 때문에) 놓치는 경우가 있어, input에 직접 리스너를 붙여
  // e.target.value를 읽는 방식으로 우회한다.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // 돌아왔을 때 입력창을 store에 남아있는 검색어로 되돌려놓는다 — value가 아니라 네이티브
    // 엘리먼트를 직접 쓰는 구조라(아래 주석 참고) 마운트 시 한 번 직접 넣어줘야 한다.
    el.value = useDictionaryView.getState().query;
    bind(el, { IMEMode: "toHiragana" });
    const handleInput = () => {
      // 빈 사전에서 치기 시작했다 — 기록에 한 칸 쌓아서, 뒤로가기가 사전을 벗어나지 않고 이 글자만
      // 지우게 한다(아래 "사전의 방문 기록" 주석).
      if (el.value.trim() && onEmptyEntryRef.current) {
        onEmptyEntryRef.current = false;
        navigate("/dictionary", { state: DRAFT_STATE });
      }
      setQuery(el.value);
      setShowSuggestions(true);
      setActiveIndex(-1);
    };
    el.addEventListener("input", handleInput);
    return () => {
      unbind(el);
      el.removeEventListener("input", handleInput);
    };
  }, [setQuery, navigate]);

  const debouncedQuery = useDebouncedValue(query, 200);
  const suggestions = useMemo(() => searchDictionary(debouncedQuery, 8), [debouncedQuery]);
  const results = useMemo(
    () => (committedQuery ? searchDictionary(committedQuery, 50) : []),
    [committedQuery]
  );

  const setInputValue = useCallback(
    (value: string) => {
      setQuery(value);
      if (inputRef.current) inputRef.current.value = value;
    },
    [setQuery]
  );

  // **넓은 화면(lg 이상)은 "목록 + 상세 패널" 2단이다**(한자 페이지와 같은 틀). 예전엔 결과 줄이
  // 화면 끝까지 늘어나 단어(맨 왼쪽)와 뜻(맨 오른쪽)이 1,300px 떨어져 있었고, 단어를 누를 때마다
  // 상세 페이지로 넘어갔다 돌아와야 했다. 패널에서는 목록을 보면서 연달아 고르고 ↑/↓로 옮긴다.
  // 좁은 화면은 예전 그대로 단어 상세 주소로 간다.
  const isWide = useMediaQuery(WIDE_SCREEN_QUERY);
  const panelWordId = useDictionaryView((s) => s.panelWordId);

  // **입력창에 포커스를 알아서 준다**(사용자 요청) — 사전에 들어왔을 때와, 뒤로가기로 빈 사전이 됐을 때.
  // 사전에 오는 이유는 거의 "찾아보려고"라 입력창을 한 번 더 누르게 하지 않는다.
  // - 이렇게 준 포커스로는 자동완성을 열지 않는다(`autoFocusing`). 남아 있던 검색어로 목록이 결과 위를 덮는다.
  // - 좁은 화면에서 결과가 떠 있으면 주지 않는다 — 폰 키보드가 올라와 결과 절반을 가린다.
  // - iOS Safari는 사용자 동작 밖의 focus()로는 키보드를 띄우지 않는다(커서만 간다). 막을 방법이 없다.
  const autoFocusing = useRef(false);
  const focusSearchInput = useCallback(() => {
    const el = inputRef.current;
    if (!el || document.activeElement === el) return;
    autoFocusing.current = true;
    el.focus({ preventScroll: true });
    autoFocusing.current = false;
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);
  useEffect(() => {
    if (isWide || !useDictionaryView.getState().committedQuery) focusSearchInput();
    // 들어왔을 때 한 번만 — 화면 폭이 바뀔 때마다 포커스를 뺏지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setPanelWordId = useDictionaryView((s) => s.setPanelWordId);

  // **사전의 방문 기록은 한 가지 규칙을 따른다 — 입력창에 글자가 있는 화면 밑에는 항상 빈 사전이 있다.**
  // 그래서 검색어가 보이는 화면에서 뒤로가기를 하면 사전을 벗어나지 않고 빈 사전으로 내려온다(사용자 요청).
  // - 검색한 화면은 주소(`?q=`)에 싣는다. 예전엔 기록에 안 남아서 뒤로가기가 사전 밖으로 나갔다.
  // - 검색하기 전에 치기만 한 글자도 기록 한 칸이다(`DRAFT_STATE` — 주소는 그대로 `/dictionary`). 치기
  //   시작할 때 한 칸 쌓고, 그 자리에서 검색하면 그 칸을 검색으로 바꾼다(replace) — 두 번 눌러야 빠지지 않게.
  // - 탭·링크로 빈 `/dictionary`에 왔는데 남아 있던 검색이 있으면 그 위에 한 칸 **쌓는다**(push). 예전엔
  //   갈아끼워서(replace) 그 밑에 빈 사전이 없었고, 검색어가 채워진 채 뒤로가기를 하면 사전을 벗어났다.
  // - 뒤로가기(POP)로 온 빈 `/dictionary`는 그 칸이 뜻하는 대로 비운다. 칸마다(key) 한 번만 처리한다.
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get("q");
  const urlWordId = searchParams.get("w");
  const navigationType = useNavigationType();
  const location = useLocation();
  const { pathname } = location;
  const isDraftEntry = (location.state as { dictionaryDraft?: unknown } | null)?.dictionaryDraft === true;
  // 지금 칸이 "검색어 없는 빈 사전"인지 — 여기서 치기 시작하면 위에 칸을 하나 쌓는다.
  const onEmptyEntry = pathname === "/dictionary" && !urlQuery && !isDraftEntry;
  // 지금 칸이 "검색 전에 치던 칸"인지 — 여기서 검색하면 이 칸을 갈아끼운다.
  const replaceOnSearch = isDraftEntry && !urlQuery;
  const onEmptyEntryRef = useRef(onEmptyEntry);
  onEmptyEntryRef.current = onEmptyEntry;
  const handledKey = useRef<string | null>(null);
  useEffect(() => {
    // 전환 애니메이션 동안 나가는 이 화면도 새 주소를 본다. 거르지 않으면 단어 상세로 가는 순간 검색어를
    // 주소에 적으려고 사전으로 도로 끌고 온다(실제로 그랬다).
    if (pathname !== "/dictionary") return;
    // 같은 칸을 두 번 처리하지 않는다(StrictMode의 두 번 실행에 push가 두 번 쌓이지 않게).
    if (handledKey.current === location.key) return;
    handledKey.current = location.key;
    if (urlQuery) {
      setCommittedQuery(urlQuery);
      setPanelWordId(urlWordId);
      // 뒤로/앞으로 왔을 때만 입력창을 그 칸의 검색어로 되돌린다. 앞으로 갈 때·패널 단어만 바꿀 때(replace)는
      // 건드리지 않는다 — 학습자가 친 글자를 고른 단어로 바꾸지 않게(goToWord 주석).
      if (navigationType === "POP") setInputValue(urlQuery);
      return;
    }
    if (isDraftEntry) return; // 치던 글자는 store에 그대로 있다.
    if (navigationType === "POP") {
      setCommittedQuery("");
      setPanelWordId(null);
      setInputValue("");
      focusSearchInput();
      return;
    }
    const { committedQuery: remembered, query: draft } = useDictionaryView.getState();
    if (remembered) navigate(dictionaryPath(remembered));
    else if (draft.trim()) navigate("/dictionary", { state: DRAFT_STATE });
  }, [
    pathname,
    location.key,
    urlQuery,
    urlWordId,
    isDraftEntry,
    navigationType,
    navigate,
    setCommittedQuery,
    setInputValue,
    setPanelWordId,
    focusSearchInput,
  ]);

  const goToWord = useCallback(
    (entry: WordEntry) => {
      addRecent(entry.word, entry.id);
      setShowSuggestions(false);
      // 입력창은 학습자가 친 검색어 그대로 둔다 — 고른 단어(대개 한자 표기)로 바꿔 넣으면 상세에서
      // 돌아왔을 때 「たべ」로 찾던 자리에 「食べる」가 들어 있다(실제로 보고받았다). 목록도 그 검색어로
      // 맞춘다 — 자동완성은 같은 검색어의 앞쪽 결과라 고른 단어가 목록에 들어 있고, 옛 검색어의 목록이
      // 남아 있으면 지금 보는 단어가 목록 어디에도 없다.
      const listQuery = query.trim() || entry.word;
      setCommittedQuery(listQuery);
      if (isWide) {
        setPanelWordId(entry.id);
        navigate(dictionaryPath(listQuery, entry.id), { replace: replaceOnSearch || listQuery === urlQuery });
        return;
      }
      const { to, state } = wordLink(entry.id);
      navigate(to, { state });
    },
    [addRecent, isWide, navigate, query, replaceOnSearch, setCommittedQuery, setPanelWordId, urlQuery, wordLink]
  );

  const commitSearch = useCallback(
    (term: string) => {
      if (!term.trim()) return;
      addRecent(term.trim());
      setCommittedQuery(term.trim());
      // 새로 검색하면 패널은 새 결과의 첫 단어로 간다(넓은 화면).
      setPanelWordId(null);
      setShowSuggestions(false);
      // 치던 칸에서 검색했으면 그 칸을 검색으로 바꾼다. 같은 검색을 또 눌렀으면 칸을 더 쌓지 않는다
      // (뒤로가기가 같은 화면에서 헛돌지 않게).
      navigate(dictionaryPath(term.trim()), { replace: replaceOnSearch || term.trim() === urlQuery });
    },
    [addRecent, navigate, replaceOnSearch, setCommittedQuery, setPanelWordId, urlQuery]
  );

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions || suggestions.length === 0) {
      if (e.key === "Enter") commitSearch(query);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        goToWord(suggestions[activeIndex]);
      } else {
        commitSearch(query);
      }
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  }

  // 패널은 비어 있지 않게 — 고른 단어가 없으면(새로 검색했다) 결과의 첫 단어를 보여준다.
  const panelEntry = useMemo(() => {
    const picked = panelWordId ? findWordById(panelWordId) : undefined;
    return picked ?? results[0] ?? null;
  }, [panelWordId, results]);
  const panelIndex = panelEntry ? results.findIndex((r) => r.id === panelEntry.id) : -1;

  // 넓은 화면에서 목록 줄을 누르거나 ↑/↓로 옮기기 — 기록은 쌓지 않고(고르는 것이지 이동이 아니다) 주소의
  // `w`만 갈아끼운다. 예전엔 주소를 안 바꿔서 새로고침·뒤로가기 뒤에 패널이 처음 고른 단어로 되돌아갔다.
  const showInPanel = useCallback(
    (id: string) => {
      setPanelWordId(id);
      if (committedQuery) navigate(dictionaryPath(committedQuery, id), { replace: true, state: location.state });
    },
    [committedQuery, location.state, navigate, setPanelWordId]
  );

  // ↑/↓로 목록을 옮긴다(넓은 화면, 입력창 밖에서만 — 입력창의 ↑/↓는 자동완성 몫이다).
  useEffect(() => {
    if (!isWide || results.length === 0) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")) return;
      if (document.querySelector("[data-modal]")) return;
      e.preventDefault();
      const next = results[Math.min(Math.max(panelIndex + (e.key === "ArrowDown" ? 1 : -1), 0), results.length - 1)];
      if (next) showInPanel(next.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isWide, results, panelIndex, showInPanel]);

  // 고른 줄이 목록 칸 밖에 있으면 보이게 굴린다(키보드로 옮길 때).
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!isWide) return;
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  }, [isWide, panelEntry]);

  const renderResult = (entry: WordEntry) => (
    <li key={entry.id}>
      {isWide ? (
        <CompactResultRow
          entry={entry}
          active={panelEntry?.id === entry.id}
          onClick={() => {
            addRecent(entry.word, entry.id);
            showInPanel(entry.id);
          }}
        />
      ) : (
        <ResultRow
          entry={entry}
          onClick={() => {
            addRecent(entry.word, entry.id);
            const { to, state } = wordLink(entry.id);
            navigate(to, { state });
          }}
        />
      )}
    </li>
  );

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:max-w-6xl lg:px-8">
      <h2 className="text-xl text-primary lg:text-2xl">📖 사전</h2>

      <div className="lg:mt-4 lg:grid lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* 넓은 화면에서 왼쪽 칸(검색·목록)은 붙박이다 — 오른쪽 상세가 길어(뜻마다 예문) 페이지가
            내려가도 목록은 제자리에 있고, 목록만 안에서 스크롤한다. 높이는 한자·오십음도 패널과 같은 계산. */}
        <div className="lg:sticky lg:top-6 lg:flex lg:max-h-[calc(var(--app-height,100svh)-11.5rem)] lg:flex-col">
          {/* 좁은 화면에선 입력창이 맨 위에 붙어 있다 — 결과·검색 기록이 길어 내려 봐도 다시 검색하러
              끝까지 올라가지 않게(사용자 요청). 바탕을 칠해 밑으로 지나가는 목록을 가린다. 넓은 화면은
              왼쪽 칸 전체가 붙박이라 필요 없다. */}
          <div className="sticky top-0 z-10 -mx-4 mt-2 bg-white px-4 py-2 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mt-0 lg:shrink-0 lg:px-0 lg:py-0">
            {/* 자동완성 목록(absolute w-full)의 기준을 입력창 폭으로 묶는다. 없으면 바깥의 sticky 줄(-mx-4 px-4)이
                기준이 되어, 목록이 그 줄 폭만큼 넓어진 채 안쪽 여백에서 시작해 화면 오른쪽으로 넘쳤다. */}
            <div className="relative">
              <input
                ref={inputRef}
                defaultValue=""
                onFocus={() => {
                  if (!autoFocusing.current) setShowSuggestions(true);
                }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                onKeyDown={handleKeyDown}
                placeholder="한자 / 가나 / 로마자 / 한국어 뜻으로 검색 (예: 물)"
                className="w-full rounded-2xl border-2 border-gray-100 px-4 py-3 font-ja text-lg shadow-sm focus:border-primary/40 focus:outline-none"
              />

              {/* 회화·작문의 자동완성과 같은 목록이다 — 줄바꿈 처리 같은 모양을 한 곳에서 고치려고. */}
              <JapaneseSuggestionList
                suggestions={showSuggestions && query ? suggestions : []}
                activeIndex={activeIndex}
                onSelect={goToWord}
              />
            </div>
          </div>

          {committedQuery && (
            <div className="mt-6 lg:flex lg:min-h-0 lg:flex-col">
              <p className="mb-2 text-sm text-gray-400 lg:shrink-0">
                "{committedQuery}" 검색 결과 {results.length}건
              </p>
              {/* 검색어에 한자가 있으면 한자 페이지와 같은 상세 시트로 바로 갈 수 있게 한다
                  (水 하나만 쳐도 단어 목록만 나오고 그 한자 자체는 볼 길이 없었다). */}
              {kanjiInText(committedQuery).length > 0 && (
                <div className="mb-4 lg:shrink-0">
                  <p className="mb-1 text-xs text-gray-400">한자</p>
                  <KanjiChips text={committedQuery} scope="dictionary-query" />
                </div>
              )}
              {results.length === 0 ? (
                <p className="text-gray-300">검색 결과가 없습니다.</p>
              ) : (
                // 넓은 화면은 목록만 안에서 스크롤한다. p-1은 테두리·그림자가 스크롤 경계에 잘리지 않게.
                <ul ref={listRef} className="flex flex-col gap-2 lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1">
                  {results.slice(0, AD_AFTER_RESULT).map(renderResult)}
                  {/* 광고는 다섯 번째 결과 뒤(결과가 그보다 적으면 맨 끝)에 하나만. 결과와 같은 층의
                      형제로 두어야 key가 유지되어 검색어를 바꿔도 광고를 다시 요청하지 않는다
                      (Fragment로 결과 안에 넣으면 위치가 바뀔 때마다 새로 마운트된다). 결과가 없을 땐
                      두지 않는다 — 내용 없는 화면의 광고는 애드센스 정책 위반이다. */}
                  <li key="ad">
                    <AdSlot slot={AD_SLOTS.dictionaryList} className="py-2" />
                  </li>
                  {results.slice(AD_AFTER_RESULT).map(renderResult)}
                </ul>
              )}
            </div>
          )}

          {/* 검색 기록은 결과 아래에 한 줄씩 쌓는다(사용자 요청 — 예전엔 입력창 밑의 알약 칩이었다).
              고른 단어는 뜻까지 보여 주고 누르면 그 단어로 바로 가며, 직접 친 검색어는 다시 검색한다.
              넓은 화면에선 왼쪽 칸 높이가 묶여 있어 결과 목록 몫을 다 먹지 않게 따로 스크롤한다. */}
          {recentItems.length > 0 && (
            <div className="mt-6 lg:flex lg:max-h-64 lg:shrink-0 lg:flex-col">
              <div className="flex items-center justify-between lg:shrink-0">
                <p className="text-sm text-gray-400">최근 검색</p>
                <button onClick={clearRecent} className="text-xs text-gray-300">
                  전체 삭제
                </button>
              </div>
              <ul className="mt-2 flex flex-col gap-2 lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1">
                {recentItems.map(({ item, entry }) => (
                  <li key={entry ? `w:${entry.id}` : `t:${item.term}`}>
                    <button
                      onClick={() => {
                        if (entry) {
                          goToWord(entry);
                          return;
                        }
                        setInputValue(item.term);
                        commitSearch(item.term);
                      }}
                      className="w-full rounded-2xl border-2 border-gray-100 bg-white px-3 py-2 text-left"
                    >
                      {entry ? (
                        <>
                          <div className="flex items-baseline gap-2">
                            <span className="shrink-0 whitespace-nowrap font-ja text-base text-gray-700">
                              {headwordDisplay(entry).main}
                            </span>
                            {headwordDisplay(entry).sub && (
                              <span className="min-w-0 truncate font-ja text-xs text-gray-400">
                                {headwordDisplay(entry).sub}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-sm text-gray-500">{displayMeaning(entry)}</p>
                        </>
                      ) : (
                        <span className="font-mixed text-sm text-gray-600">🔍 {item.term}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {isWide && (
          <section className="min-w-0 rounded-3xl border-2 border-primary/10 bg-white p-6 shadow-sm">
            {panelEntry ? (
              <>
                {/* 같은 화면을 단어 상세 페이지로도 열 수 있게(주소 공유·새 탭). */}
                <div className="flex justify-end">
                  <Link {...wordLink(panelEntry.id)} className="text-xs text-gray-400 hover:text-info">
                    단어 페이지로 열기 ↗
                  </Link>
                </div>
                <WordDetail key={panelEntry.id} entry={panelEntry} />
              </>
            ) : (
              <div className="py-16 text-center text-gray-400">
                <p className="text-4xl">📖</p>
                <p className="mt-3">단어를 검색하면 여기에 뜻·활용·예문이 나와요.</p>
                <p className="mt-1 text-sm text-gray-300">목록에서 ↑ ↓ 키로 옮겨 볼 수 있어요.</p>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default DictionaryPage;
