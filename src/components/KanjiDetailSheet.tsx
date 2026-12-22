import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import KanjiStrokeOrder from "./KanjiStrokeOrder";
import KanjiWritingPad from "./KanjiWritingPad";
import SegmentedTabs from "./SegmentedTabs";
import LoadingMascot from "./LoadingMascot";
import KanjiRelations from "./KanjiRelations";
import RadicalDetail from "./RadicalDetail";
import KanjiTypefaceViewer from "./KanjiTypefaceViewer";
import { KanjiLabelColumn, LabelPickerButton, SIDE_BUTTON_CLASS } from "./KanjiLabels";
import { copyToClipboard } from "../lib/clipboard";
import type { KanjiLabelId } from "../lib/kanjiLabels";
import { findWordsContainingKanji, displayMeaning } from "../lib/dictionary";
import { getKanjiEntry, getKoreanReadingForWord } from "../lib/kanji";
import { useHistoryOverlay } from "../hooks/useHistoryOverlay";
import { useWordLink } from "../hooks/useWordLink";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { useKanjiWordsShown } from "../stores/pageStateStore";
import type { KanjiEntry } from "../types/kanji";
import { useScrollLock } from "../hooks/useScrollLock";
import { useKanjiLearnedToggle } from "../hooks/useKanjiLearnedToggle";

import { swipeDirection } from "../lib/swipe";
import { formatHun, shortKoreanLabel } from "../lib/kanjiHun";

/** 따라 쓰기 칸 크기 — 옆 버튼 줄을 그 칸의 세로 가운데에 맞추려고 여기서 정해 넘긴다. */
const WRITING_PAD_SIZE = 240;

/** 한자 목록에서 열었을 때만 준다 — 다른 화면(단어 칩·문장 속 한자)에서는 옆 글자라는 게 없다. */
export type KanjiSheetNav = {
  /** "3 / 80" */
  position: string;
  onPrev?: () => void;
  onNext?: () => void;
  /** 하단 이전/다음 버튼에 보여줄 옆 글자 */
  prev?: KanjiEntry;
  next?: KanjiEntry;
  /** 필터(라벨) 안에서 넘기는 중이면 그 표시(「★」) — 하단 버튼이 「이전 ★」로 바뀐다. */
  scopeMark?: string;
};

/** 한자 페이지에서만 주는 라벨 연결(칩 → 필터, 이름 바꾸기). */
export type KanjiLabelActions = {
  onFilterLabel?: (id: KanjiLabelId) => void;
  onManageLabels?: () => void;
};

/**
 * 한자 상세 시트. `char`가 앱 한자면 한자 상세, 부수(亻·艹…)면 부수 상세(`RadicalDetail`)를 그린다 —
 * 칩을 눌러 한자와 부수를 오가는 길이 같은 방문 기록 한 줄이라 시트도 하나다.
 */
function KanjiDetailSheet({
  char,
  onClose,
  onLeave = onClose,
  nav,
  onSelectChar,
  labelActions,
}: {
  char: string | null;
  labelActions?: KanjiLabelActions;
  onClose: () => void;
  /** 활용 단어를 눌러 단어 상세로 떠날 때. 기본은 닫기. */
  onLeave?: () => void;
  /** 한자일 때만 쓴다. */
  nav?: KanjiSheetNav;
  /**
   * 비슷한 한자·부품·부수 칩을 눌렀을 때. **방문 기록에 한 칸 쌓을 것** — 뒤로가기가 앞 글자로 돌아와야 한다
   * (예전엔 갈아끼우거나 시트 안에서만 바꿔서, 뒤로가기가 한자 목록·사전으로 떨어졌다. 실제로 보고받았다).
   * 한자 페이지는 `?k=`를 push하고, 다른 자리는 `useHistoryOverlay`의 `open`을 다시 부른다.
   */
  onSelectChar: (char: string) => void;
}) {
  // 떠 있는 동안 뒤쪽 본문의 스크롤을 멈춘다(useScrollLock).
  useScrollLock(char !== null);
  const entry = char ? getKanjiEntry(char) : undefined;
  const sheetRef = useRef<HTMLDivElement>(null);

  return (
    <AnimatePresence>
      {char && (
        <motion.div
          data-modal
          className="fixed inset-0 z-20 flex items-end justify-center bg-black/30 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            // 내용이 늘 화면보다 길어서 85%에서 멈추지 않고 거의 끝까지 키운다(index.css의 data-sheet-tall).
            data-sheet-tall
            ref={sheetRef}
            className="max-h-[calc(100svh-1.5rem)] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            {entry ? (
              <KanjiDetail
                entry={entry}
                nav={nav}
                onClose={onClose}
                onLeave={onLeave}
                onSelectChar={onSelectChar}
                labelActions={labelActions}
                swipeable
              />
            ) : (
              <Suspense fallback={<LoadingMascot />}>
                <RadicalDetail
                  char={char}
                  onClose={onClose}
                  onSelect={(next) => {
                    onSelectChar(next);
                    sheetRef.current?.scrollTo({ top: 0 });
                  }}
                />
              </Suspense>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * 한자 상세의 내용 — 좁은 화면은 위 시트 안에, 넓은 화면은 한자 페이지 오른쪽 패널에 그린다
 * (오십음도의 `KanaDetail`과 같은 나눔). 두 벌로 만들지 말 것.
 */
export function KanjiDetail({
  entry,
  nav,
  onClose,
  onLeave,
  swipeable = false,
  strokeSize = 180,
  onSelectChar,
  labelActions,
}: {
  entry: KanjiEntry;
  labelActions?: KanjiLabelActions;
  nav?: KanjiSheetNav;
  /** 비슷한 한자·부품·부수 칩을 눌렀을 때. 없으면 칩을 그리지 않는다. */
  onSelectChar?: (char: string) => void;
  /** 없으면 닫기 버튼을 그리지 않는다(넓은 화면의 패널은 닫을 게 없다). */
  onClose?: () => void;
  onLeave?: () => void;
  /** 좌우 스와이프로 넘기기 — 손가락으로 쓰는 시트에서만. */
  swipeable?: boolean;
  strokeSize?: number;
}) {
  // 획순 보기 ↔ 따라 쓰기. 열려 있던 시트 상태는 저장하지 않는다는 규칙대로 로컬 state다.
  // 옆 글자로 넘겨도 유지한다 — 따라 쓰기를 연달아 하는 흐름이다.
  const [view, setView] = useState<"order" | "write">("order");
  // 넘긴 방향(들어오는 글자가 어느 쪽에서 미끄러져 오는지). 1 = 다음, -1 = 이전.
  // 시트가 닫히면 이 컴포넌트째 언마운트되므로, 다음에 목록에서 연 글자는 옆에서 미끄러져 오지 않는다.
  const [direction, setDirection] = useState(0);
  const swipeStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const goPrev = nav?.onPrev
    ? () => {
        setDirection(-1);
        nav.onPrev?.();
      }
    : undefined;
  const goNext = nav?.onNext
    ? () => {
        setDirection(1);
        nav.onNext?.();
      }
    : undefined;

  // ←/→ 키로도 넘긴다(넓은 화면의 패널은 이게 주된 넘김이다).
  const onPrev = nav?.onPrev;
  const onNext = nav?.onNext;
  useEffect(() => {
    if (!onPrev && !onNext) return;
    function onKey(e: KeyboardEvent) {
      // 패널 뒤에 시트·다이얼로그(퀴즈, 문장 속 한자)가 떠 있으면 그쪽 몫이다.
      if (!onClose && document.querySelector("[data-modal]")) return;
      if (e.key === "ArrowLeft" && onPrev) {
        setDirection(-1);
        onPrev();
      } else if (e.key === "ArrowRight" && onNext) {
        setDirection(1);
        onNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext, onClose]);

  // 손가락은 pointer가 아니라 **touch 이벤트**로 잰다 (잘 안 넘어간다는 보고). 비스듬히 밀어 세로 성분이 조금만 있어도
  // 브라우저가 스크롤을 시작하며 pointercancel을 보내, pointerup이 아예 안 와서 넘김을 놓쳤다. touchend는 스크롤이
  // 시작돼도 온다. 마우스·펜은 pointer로 잰다(touch에서 오는 pointer는 건너뛴다 — 둘 다 받으면 두 칸 넘어간다).
  function swipeBegin(target: EventTarget, x: number, y: number) {
    // 따라 쓰기 칸에서 긋는 획은 넘김이 아니다.
    const fromPad = (target as Element).closest("[data-no-swipe]");
    swipeStart.current = fromPad ? null : { x, y, t: performance.now() };
  }

  function swipeEnd(x: number, y: number) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dir = swipeDirection(x - start.x, y - start.y, performance.now() - start.t);
    // 손가락을 왼쪽으로 밀면 다음 글자(책장을 넘기는 방향).
    if (dir === 1) goNext?.();
    else if (dir === -1) goPrev?.();
  }

  function handlePointerDown(e: React.PointerEvent) {
    if (e.pointerType !== "touch") swipeBegin(e.target, e.clientX, e.clientY);
  }
  function handlePointerUp(e: React.PointerEvent) {
    if (e.pointerType !== "touch") swipeEnd(e.clientX, e.clientY);
  }
  function handleTouchStart(e: React.TouchEvent) {
    // 두 손가락(확대)은 넘김이 아니다.
    if (e.touches.length !== 1) {
      swipeStart.current = null;
      return;
    }
    swipeBegin(e.target, e.touches[0].clientX, e.touches[0].clientY);
  }
  function handleTouchEnd(e: React.TouchEvent) {
    const t = e.changedTouches[0];
    if (t) swipeEnd(t.clientX, t.clientY);
  }

  // 서체 보기 팝업도 방문 기록 한 칸이다 — 뒤로가기가 시트가 아니라 팝업부터 닫는다.
  const typefaces = useHistoryOverlay("typeface", entry.kanji);
  // 학습 완료로 "표시할 때"만 XP 지급 + 축하 효과 (되돌릴 때는 아무 일도 없음) — 격자 팝업과 같은 훅.
  const { isLearned, toggle: handleToggleLearned } = useKanjiLearnedToggle(entry.kanji, entry.jlptLevel);
  const learnedList = useKanjiProgressStore((s) => s.learned);
  const swipe = swipeable && nav;
  // 옆 버튼 줄은 획순(또는 따라 쓰기) 칸의 세로 가운데에 맞춘다 — 칸 아래 「다시보기」 줄까지 합친 높이의 가운데가 아니다.
  const sideTop = (view === "write" ? WRITING_PAD_SIZE : strokeSize) / 2;

  return (
    <div
      ref={rootRef}
      onPointerDown={swipe ? handlePointerDown : undefined}
      onPointerUp={swipe ? handlePointerUp : undefined}
      onTouchStart={swipe ? handleTouchStart : undefined}
      onTouchEnd={swipe ? handleTouchEnd : undefined}
      onTouchCancel={() => (swipeStart.current = null)}
      // 가로 제스처는 브라우저가 가져가지 않게(뒤로 가기 제스처·가로 스크롤) — 세로 스크롤만 맡긴다.
      style={swipe ? { touchAction: "pan-y" } : undefined}
    >
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">{entry.jlptLevel}</span>
        {nav && (
          <div className="flex items-center gap-1 text-sm text-gray-400">
            <button
              onClick={goPrev}
              disabled={!goPrev}
              className="h-8 w-8 rounded-full text-lg hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="이전 한자"
            >
              ‹
            </button>
            <span className="min-w-14 text-center">{nav.position}</span>
            <button
              onClick={goNext}
              disabled={!goNext}
              className="h-8 w-8 rounded-full text-lg hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="다음 한자"
            >
              ›
            </button>
          </div>
        )}
        {onClose ? (
          <button onClick={onClose} className="text-2xl leading-none text-gray-400" aria-label="닫기">
            ×
          </button>
        ) : (
          // 넘김 버튼이 가운데 오도록 자리만 맞춘다.
          <span className="w-10" aria-hidden />
        )}
      </div>

      {/* 글자가 바뀌면 넘긴 쪽에서 미끄러져 들어온다. exit는 두지 않는다 — 두 글자가 잠깐
          겹치면 시트 높이가 출렁인다. */}
      <motion.div
        key={entry.kanji}
        initial={direction === 0 ? false : { x: direction * 48, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        <SegmentedTabs
          className="mt-3"
          fill
          options={[
            { key: "order", label: "획순 보기" },
            { key: "write", label: "✍️ 따라 쓰기" },
          ]}
          value={view}
          onChange={setView}
        />

        <div className="relative mt-3 flex justify-center">
          {/* 붙은 라벨은 왼쪽 세로 줄 — 오른쪽 줄과 대칭. */}
          <KanjiLabelColumn
            kanji={entry.kanji}
            onFilterLabel={labelActions?.onFilterLabel}
            className="absolute left-1.5 z-10 -translate-y-1/2"
            style={{ top: sideTop }}
          />
          {/* ☆(즐겨찾기·라벨)·복사는 획순 오른쪽 세로 줄에, 획순 칸과 세로 가운데를 맞춘다 — 머리에
              있으면 휴대폰에서 엄지가 너무 멀었다(사용자 요청). 글자 칸은 가운데 그대로고 따라 쓰기 칸 240px도 375px에서 안 겹친다. */}
          <div className="absolute right-0 z-10 flex -translate-y-1/2 flex-col gap-2" style={{ top: sideTop }}>
            <LabelPickerButton kanji={entry.kanji} onManageLabels={labelActions?.onManageLabels} />
            <CopyKanjiButton kanji={entry.kanji} />
            <button
              onClick={() => typefaces.open(entry.kanji)}
              aria-label={`${entry.kanji} 여러 서체로 보기`}
              title="서체 보기"
              className={`${SIDE_BUTTON_CLASS} text-base font-bold text-gray-500`}
            >
              가
            </button>
          </div>
          <div data-no-swipe={view === "write" ? "" : undefined}>
            <Suspense
              fallback={
                <div
                  className="flex items-center justify-center rounded-2xl bg-gray-50"
                  style={{ width: strokeSize, height: strokeSize }}
                >
                  <LoadingMascot />
                </div>
              }
            >
              {view === "write" ? (
                // 글자가 바뀌면 처음부터 — 앞 글자의 획 진행이 남으면 안 된다.
                <KanjiWritingPad key={entry.kanji} kanji={entry.kanji} size={WRITING_PAD_SIZE} />
              ) : (
                <KanjiStrokeOrder kanji={entry.kanji} size={strokeSize} />
              )}
            </Suspense>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-gray-400">음독</p>
            <p className="font-ja text-lg">{entry.onyomi.join("、") || "-"}</p>
          </div>
          <div>
            <p className="text-gray-400">훈독</p>
            <p className="font-ja text-lg">{entry.kunyomi.join("、") || "-"}</p>
          </div>
          <div className="col-span-2">
            {/* 훈음(손으로 쓴 데이터, 앱 한자 전부)이 있으면 그걸 — 음도 그 안에 들어 있다. */}
            <p className="text-gray-400">{entry.koreanMeaning ? "훈음" : "한국 한자음"}</p>
            <p className="text-lg">{formatHun(entry.koreanMeaning) ?? (entry.koreanReading.join("、") || "-")}</p>
            {entry.koreanMeaning?.ja && (
              <p className="mt-0.5 text-sm text-gray-600">일본어에서는 주로 「{entry.koreanMeaning.ja}」</p>
            )}
          </div>
        </div>

        <p className="mt-3 text-gray-600">{entry.meaning.join(", ")}</p>
        {/* 한자 검색의 「번호」가 이 빈도 순위다 — 어디에도 안 보이면 번호로 찾을 수가 없다. */}
        {(entry.strokeCount || entry.frequency) && (
          <p className="mt-1 text-xs text-gray-400">
            {[
              entry.strokeCount && `${entry.strokeCount}획`,
              entry.frequency && `사용 빈도 ${entry.frequency}위`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        {onSelectChar && (
          // 데이터(70KB)를 받는 동안은 비워 둔다 — 아래 활용 단어가 먼저 보여도 된다.
          <Suspense fallback={null}>
            <KanjiRelations
              kanji={entry.kanji}
              onSelect={(next) => {
                // 건너간 글자는 옆에서 미끄러져 오지 않는다(넘김이 아니다).
                setDirection(0);
                onSelectChar(next);
                // 칩은 상세 아래쪽에 있다 — 그대로 두면 바뀐 글자의 획순이 화면 위로 밀려나 있다.
                rootRef.current?.closest(".overflow-y-auto")?.scrollTo({ top: 0 });
              }}
            />
          </Suspense>
        )}

        <KanjiWords kanji={entry.kanji} onLeave={onLeave} />

        <button
          onClick={handleToggleLearned}
          className={`btn-press mt-5 w-full rounded-2xl py-3 font-bold text-white ${
            isLearned ? "bg-gray-300" : "bg-primary"
          }`}
          style={
            {
              "--btn-shadow": isLearned ? "rgb(0 0 0 / 0.15)" : "var(--color-primary-dark)",
            } as React.CSSProperties
          }
        >
          {isLearned ? "✓ 학습 완료" : "학습 완료로 표시"}
        </button>

        {/* 상세를 끝까지 읽은 자리에서 바로 옆 글자로 — 위의 ‹ ›는 스크롤해 올라가야 닿는다(사용자 요청).
            넘기면 새 글자의 획순부터 보이도록 맨 위로 올린다. */}
        {nav && (nav.prev || nav.next) && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              { entry: nav.prev, go: goPrev, label: nav.scopeMark ? `이전 ${nav.scopeMark}` : "이전 한자", arrow: "‹" },
              { entry: nav.next, go: goNext, label: nav.scopeMark ? `다음 ${nav.scopeMark}` : "다음 한자", arrow: "›" },
            ].map(({ entry: side, go, label, arrow }) => {
              if (!side || !go) return <span key={label} aria-hidden />;
              const sideLearned = learnedList.includes(side.kanji);
              return (
                <button
                  key={label}
                  onClick={() => {
                    go();
                    rootRef.current?.closest(".overflow-y-auto")?.scrollTo({ top: 0 });
                  }}
                  aria-label={`${label} ${side.kanji} 보기${sideLearned ? " (학습 완료)" : ""}`}
                  className={`btn-press flex items-center gap-2 rounded-2xl border-2 px-3 py-2 shadow-sm ${
                    sideLearned ? "border-primary/40 bg-primary/5" : "border-gray-100 bg-white"
                  } ${arrow === "›" ? "flex-row-reverse text-right" : "text-left"}`}
                >
                  <span className="text-xl text-gray-400">{arrow}</span>
                  <span className="font-ja text-2xl">{side.kanji}</span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span
                      className={`flex items-center gap-1 text-xs text-gray-400 ${
                        arrow === "›" ? "flex-row-reverse" : ""
                      }`}
                    >
                      {label}
                      {sideLearned && (
                        <span className="rounded-full bg-primary/15 px-1.5 py-px text-[10px] font-bold text-primary">
                          완료
                        </span>
                      )}
                    </span>
                    {shortKoreanLabel(side) && (
                      <span className="truncate text-sm font-bold text-gray-700">{shortKoreanLabel(side)}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </motion.div>

      {typefaces.value === entry.kanji && (
        <KanjiTypefaceViewer key={`typeface-${entry.kanji}`} kanji={entry.kanji} onClose={typefaces.close} />
      )}
    </div>
  );
}

/** 활용 단어를 처음에 보여줄 개수와, 더보기 한 번에 늘리는 개수 — 人처럼 251개인 글자가 있어 한꺼번에 펼치지 않는다. */
const WORDS_INITIAL = 4;
const WORDS_STEP = 10;

function KanjiWords({ kanji, onLeave }: { kanji: string; onLeave?: () => void }) {
  const wordLink = useWordLink();
  const words = useMemo(() => findWordsContainingKanji(kanji), [kanji]);
  const shown = useKanjiWordsShown((s) => (s.kanji === kanji ? s.count : WORDS_INITIAL));
  const show = useKanjiWordsShown((s) => s.show);
  const rest = words.length - shown;

  return (
    <div className="mt-4">
      <p className="mb-1 text-sm text-gray-400">활용 단어{words.length > 0 && ` ${words.length}개`}</p>
      {words.length === 0 ? (
        <p className="text-sm text-gray-300">예시 단어 없음</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {words.slice(0, shown).map((w) => {
            const koreanReading = getKoreanReadingForWord(w.word);
            return (
              <li key={w.id}>
                <Link {...wordLink(w.id)} onClick={onLeave} className="text-info">
                  <span className="font-ja">{w.word}</span>
                  <span className="ml-1 text-xs text-gray-400">{w.reading}</span>
                  {koreanReading && <span className="ml-1 text-xs text-gray-400">({koreanReading})</span>}
                  <span className="ml-2 text-xs text-gray-500">{displayMeaning(w)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {(rest > 0 || shown > WORDS_INITIAL) && (
        <div className="mt-2 flex gap-2">
          {rest > 0 && (
            <button
              onClick={() => show(kanji, shown + WORDS_STEP)}
              className="flex-1 rounded-2xl bg-gray-100 py-2.5 text-sm text-gray-600 hover:bg-gray-200"
            >
              더보기 ({rest}개 남음)
            </button>
          )}
          {shown > WORDS_INITIAL && (
            <button
              onClick={() => show(kanji, WORDS_INITIAL)}
              className="flex-1 rounded-2xl bg-gray-100 py-2.5 text-sm text-gray-600 hover:bg-gray-200"
            >
              접기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 이 한자를 클립보드로 — 성공하면 잠깐 ✓. 실패하면(권한·구형 브라우저) ✕로 알린다 — "복사했어요"인 척하지 않는다. */
function CopyKanjiButton({ kanji }: { kanji: string }) {
  const [state, setState] = useState<{ kanji: string; ok: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // 옆 글자로 넘기면 앞 글자의 ✓는 지운다.
  const shown = state?.kanji === kanji ? state : null;

  async function copy() {
    const ok = await copyToClipboard(kanji);
    setState({ kanji, ok });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState(null), 1500);
  }

  return (
    <button
      onClick={copy}
      aria-label={shown ? (shown.ok ? "복사했어요" : "복사하지 못했어요") : `${kanji} 복사`}
      title="복사"
      className={`${SIDE_BUTTON_CLASS} text-base ${shown ? (shown.ok ? "text-primary" : "text-danger") : "text-gray-500"}`}
    >
      {shown ? (shown.ok ? "✓" : "✕") : "📋"}
    </button>
  );
}

export default KanjiDetailSheet;
