import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import { useWordbookStore, type WordbookEntry } from "../stores/wordbookStore";
import { useSettings } from "../stores/settingsStore";
import { useSentencebookStore } from "../stores/sentencebookStore";
import { useGamificationStore } from "../stores/gamificationStore";
import { recordStudyEvent, useLearnerMemoryStore } from "../stores/learnerMemoryStore";
import { reviewTargetCount, type ReviewTargets } from "../lib/weakReview";
import { useConfettiStore } from "../stores/confettiStore";
import { displayMeaning, findWordById, levelLabel } from "../lib/dictionary";
import { useWordLink } from "../hooks/useWordLink";
import { headwordDisplay } from "../lib/headwordDisplay";
import { useMediaQuery, WIDE_SCREEN_QUERY } from "../hooks/useMediaQuery";
import { REVIEW_KEYS_HINT, useReviewKeys } from "../hooks/useReviewKeys";
import { XP_REWARDS } from "../lib/xpRewards";
import {
  buildReviewQueue,
  formatDueIn,
  isDue,
  nextDueAt,
  nextMatureStreak,
  planReviewOutcome,
  shouldGraduate,
  splitWordbook,
} from "../lib/srs";
import SegmentedTabs from "../components/SegmentedTabs";
import SentencebookList from "../components/SentencebookList";
import SentenceReviewDeck from "../components/SentenceReviewDeck";
import WordGarden from "../components/WordGarden";
import WordbookCard, { type CardExit } from "../components/WordbookCard";
import ConjugationDrillSheet from "../components/ConjugationDrillSheet";
import { isDrillableVerb } from "../lib/conjugationDrill";
import type { WordEntry } from "../types/dictionary";

// 한자 데이터(kanji.json)를 끌어오는 시트라, 열 때만 받도록 lazy로 둔다 — 단어장 청크를
// 가볍게 유지한다(번들 최적화 노트).
const WeakReviewSheet = lazy(() => import("../components/WeakReviewSheet"));
import { dangerChipClass } from "../components/iconButtonClass";
import { ALL_GROUP, useWordbookReview, useWordbookView } from "../stores/pageStateStore";

// 큐가 아직 없을 때 매번 새 배열을 만들면 아래 useMemo가 렌더마다 다시 계산된다.
const EMPTY_QUEUE: string[] = [];

function GroupChips({
  activeGroup,
  onSelect,
}: {
  activeGroup: string;
  onSelect: (id: string) => void;
}) {
  const groups = useWordbookStore((s) => s.groups);
  const createGroup = useWordbookStore((s) => s.createGroup);
  const deleteGroup = useWordbookStore((s) => s.deleteGroup);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => onSelect(ALL_GROUP)}
        className={`rounded-full px-3 py-1 text-sm ${
          activeGroup === ALL_GROUP ? "bg-primary text-white" : "bg-gray-100 text-gray-500"
        }`}
      >
        전체
      </button>
      {groups.map((g) => (
        <span
          key={g.id}
          className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm ${
            activeGroup === g.id ? "bg-primary text-white" : "bg-gray-100 text-gray-500"
          }`}
        >
          <button onClick={() => onSelect(g.id)}>{g.name}</button>
          <button
            onClick={() => {
              deleteGroup(g.id);
              if (activeGroup === g.id) onSelect(ALL_GROUP);
            }}
            aria-label={`${g.name} 그룹 삭제`}
            className="opacity-60"
          >
            ×
          </button>
        </span>
      ))}

      {adding ? (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setAdding(false)}
          onKeyDown={(e) => {
            // 폼의 암묵적 제출(Enter) 대신 명시적으로 처리한다 — 사전 검색 인풋과
            // 동일한 패턴(DictionaryPage.tsx)으로, 이 프로젝트에서 더 안정적으로 동작한다.
            if (e.key === "Enter") {
              createGroup(name);
              setName("");
              setAdding(false);
            } else if (e.key === "Escape") {
              setName("");
              setAdding(false);
            }
          }}
          placeholder="그룹 이름"
          className="w-24 rounded-full border border-gray-200 px-3 py-1 text-sm focus:outline-none"
        />
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-500"
        >
          + 그룹
        </button>
      )}
    </div>
  );
}

// 복습 큐는 "시작 시점의 스냅샷"이다 — entries가 review()/removeWord()로 바뀔 때마다
// 큐를 다시 만들면 스와이프할 때마다 진행 상황이 날아간다. 다른 탭에 갔다 와도 진행이
// 남도록 pageStateStore의 useWordbookReview에 보관한다. 그룹이 바뀌면(=부모가
// key={activeGroup}로 리마운트) 새로 만들고, 다 끝낸 뒤에는 버튼으로 새 세트를 연다.
//
// 세트에는 **복습할 때가 된 단어만** 들어간다(`buildReviewQueue`). 오른쪽은 "알아요",
// 왼쪽은 "모르겠어요"이고 둘 다 SRS에 반영된다. 삭제는 스와이프가 아니라 카드 아래 버튼이다 —
// 예전엔 왼쪽이 삭제라 "모른다"를 SRS에 알릴 길이 없었고, 간격은 늘어나기만 했다.
//
// `entries`에는 졸업한 단어가 없다(부모가 뺀다). 외운 단어에서 두 번 더 "알아요"하면 이 복습에서
// 졸업하고, 그 자리에서 한 줄로 알려준다 — 말없이 사라지면 지워진 줄 안다.
function ReviewDeck({
  group,
  entries,
  graduatedCount,
}: {
  group: string;
  entries: WordbookEntry[];
  graduatedCount: number;
}) {
  const review = useWordbookStore((s) => s.review);
  const matureDays = useSettings((s) => s.matureDays);
  const graduationReviews = useSettings((s) => s.graduationReviews);
  const removeWord = useWordbookStore((s) => s.removeWord);
  const restoreEntry = useWordbookStore((s) => s.restoreEntry);
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const celebrate = useConfettiStore((s) => s.celebrate);

  const session = useWordbookReview((s) => (s.session?.group === group ? s.session : null));
  const startSession = useWordbookReview((s) => s.start);
  const setQueueInStore = useWordbookReview((s) => s.setQueue);
  const showFurigana = useWordbookView((s) => s.showFurigana);
  const setMode = useWordbookView((s) => s.setMode);
  const [undo, setUndo] = useState<WordbookEntry | null>(null);
  const [graduatedWord, setGraduatedWord] = useState<string | null>(null);
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [exitDir, setExitDir] = useState<CardExit>("left");
  // "지금 복습할 단어가 있나"를 판단하는 기준 시각. 렌더마다 Date.now()를 부르면 값이
  // 흔들리므로(순수하지 않다) 세트를 새로 열 때·끝낼 때만 갱신한다.
  const [now, setNow] = useState(() => Date.now());

  // Framer Motion의 drag 제스처가 (특히 터치패드/트랙패드 등에서) onDragEnd를 한
  // 스와이프에 두 번 이상 발생시키는 경우가 있어, 같은 카드에 대한 중복 처리를 막는다.
  // ref는 즉시 반영되고 배치/재렌더의 영향을 받지 않아 이런 가드에 적합하다.
  // 같은 카드가 큐에 다시 들어오는 경우(실행 취소·새 세트)에는 반드시 비울 것 — 안 그러면
  // 그 카드의 첫 스와이프가 조용히 무시된다.
  const lastHandledRef = useRef<string | null>(null);

  function begin(extra: boolean) {
    const at = Date.now();
    lastHandledRef.current = null;
    setRevealedId(null);
    setNow(at);
    startSession(group, buildReviewQueue(entries, at, { includeNotDue: extra }), extra);
  }

  // 그 그룹의 큐가 아직 없을 때만 새로 만든다. useEffect가 아니라 useLayoutEffect인 이유는
  // 페인트 전에 끝내야 "복습 다 끝났습니다" 화면이 한 프레임 깜빡이지 않기 때문.
  useLayoutEffect(() => {
    if (session) return;
    const at = Date.now();
    startSession(group, buildReviewQueue(entries, at));
  }, [session, group, entries, startSession]);

  const queue = session?.queue ?? EMPTY_QUEUE;
  const total = session?.total ?? 0;
  const setQueue = (next: (q: string[]) => string[]) => setQueueInStore(next(queue));

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    if (!graduatedWord) return;
    const t = setTimeout(() => setGraduatedWord(null), 6000);
    return () => clearTimeout(t);
  }, [graduatedWord]);

  function handleSwipe(wordId: string, direction: "left" | "right") {
    if (lastHandledRef.current === wordId) return;
    lastHandledRef.current = wordId;

    const entry = entries.find((e) => e.wordId === wordId);
    const know = direction === "right";
    if (entry) {
      const at = Date.now();
      const outcome = planReviewOutcome(entry.srs, know, at);
      const word = findWordById(wordId);
      if (outcome.updateSrs) {
        // store가 하는 계산과 같은 함수로 미리 본다(졸업 여부를 알리려고).
        const graduates = shouldGraduate(
          nextMatureStreak(entry.srs, know, entry.matureReviews ?? 0, matureDays),
          graduationReviews
        );
        review(wordId, know);
        if (graduates) setGraduatedWord(word?.word ?? wordId);
      }
      if (outcome.grantXp) recordProgress(XP_REWARDS.wordReviewed);
      if (word) {
        recordStudyEvent({
          type: know ? "word-review-known" : "word-review-unknown",
          subject: word.word,
          level: word.jlptLevel ?? undefined,
        });
      }
    }
    if (know) celebrate();
    setExitDir(direction);
    setQueue((q) => q.filter((id) => id !== wordId));
    if (queue.length <= 1) setNow(Date.now());
  }

  function handleRemove(wordId: string) {
    const entry = entries.find((e) => e.wordId === wordId) ?? null;
    removeWord(wordId);
    setUndo(entry);
    setExitDir("remove");
    setQueue((q) => q.filter((id) => id !== wordId));
  }

  function handleUndo() {
    if (!undo) return;
    restoreEntry(undo);
    lastHandledRef.current = null;
    setRevealedId(null);
    setUndo(null);
    setQueue((q) => [undo.wordId, ...q]);
  }

  const visibleWords = useMemo(
    () =>
      queue
        .slice(0, 3)
        .map((id) => ({ id, word: findWordById(id) }))
        .filter((v): v is { id: string; word: NonNullable<ReturnType<typeof findWordById>> } =>
          Boolean(v.word)
        ),
    [queue]
  );

  // 키보드로도 넘긴다(useReviewKeys). 단어 카드는 앞면에서도 스와이프되므로 뒤집기 전 ←/→도 받는다.
  const currentId = queue[0] ?? null;
  useReviewKeys({
    enabled: currentId !== null,
    revealed: revealedId === currentId,
    answerBeforeReveal: true,
    onReveal: () => setRevealedId(currentId),
    onAnswer: (know) => currentId && handleSwipe(currentId, know ? "right" : "left"),
  });

  const graduationBar = graduatedWord && (
    <div className="mt-4 rounded-2xl bg-primary/10 px-4 py-2 text-center text-sm text-primary">
      🎓 <span className="font-ja">{graduatedWord}</span> 졸업! 이제 목록·복습에 안 나와요.
    </div>
  );

  if (entries.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center text-gray-400">
        <p>
          {graduatedCount > 0
            ? "담아둔 단어를 모두 졸업했어요 🎓 새 단어를 담아보세요."
            : "아직 담아둔 단어가 없어요. 사전에서 단어를 찾아 담아보세요."}
        </p>
        <Link
          to="/dictionary"
          className="btn-press rounded-2xl bg-primary px-5 py-2.5 font-bold text-white"
          style={{ ["--btn-shadow" as string]: "var(--color-primary-dark)" }}
        >
          📖 사전에서 찾기
        </Link>
        {graduationBar}
      </div>
    );
  }

  const undoBar = undo && (
    <div className="mt-4 flex items-center gap-3 rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-600">
      <span>단어를 삭제했습니다.</span>
      <button onClick={handleUndo} className="font-bold text-info">
        실행 취소
      </button>
    </div>
  );

  if (queue.length === 0) {
    const dueCount = entries.filter((e) => isDue(e.srs, now)).length;
    const next = nextDueAt(entries, now);
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center text-gray-400">
        {total > 0 ? (
          <p>이번 복습 세트를 모두 끝냈습니다! 🎉</p>
        ) : (
          <p>지금 복습할 단어가 없어요.</p>
        )}
        {dueCount > 0 ? (
          <button
            onClick={() => begin(false)}
            className="btn-press rounded-2xl bg-primary px-5 py-3 text-white"
          >
            복습할 단어 {dueCount}개 시작
          </button>
        ) : (
          next !== null && <p className="text-sm">다음 복습: {formatDueIn(next, now)}</p>
        )}
        <button onClick={() => setMode("garden")} className="rounded-2xl bg-primary/10 px-5 py-2.5 text-primary">
          🌱 정원 보러 가기
        </button>
        <button onClick={() => begin(true)} className="text-sm text-info">
          그래도 더 복습하기
        </button>
        {undoBar}
        {graduationBar}
      </div>
    );
  }

  const topId = queue[0];
  const revealed = revealedId === topId;

  return (
    <div className="mt-4 flex flex-col items-center">
      <p className="mb-3 text-sm text-gray-400">
        {total - queue.length + 1} / {total}
        {session?.extra && " · 더 복습하기"}
      </p>
      <div className="relative h-72 w-full max-w-sm">
        <AnimatePresence custom={exitDir}>
          {visibleWords
            .slice()
            .reverse()
            .map(({ id, word }) => (
              <WordbookCard
                key={id}
                entry={word}
                isTop={id === topId}
                revealed={revealedId === id}
                showFurigana={showFurigana}
                onReveal={() => setRevealedId(id)}
                onSwipe={(dir) => handleSwipe(id, dir)}
              />
            ))}
        </AnimatePresence>
      </div>

      {/* 스와이프가 불편한 환경(마우스·키보드)을 위해 같은 동작을 버튼으로도 둔다. */}
      <div className="mt-4 flex w-full max-w-sm gap-2">
        {revealed ? (
          <>
            <button
              onClick={() => handleSwipe(topId, "left")}
              className="btn-press flex-1 rounded-2xl bg-info/10 py-3 text-info"
            >
              모르겠어요
            </button>
            <button
              onClick={() => handleSwipe(topId, "right")}
              className="btn-press flex-1 rounded-2xl bg-primary py-3 text-white"
            >
              알아요
            </button>
          </>
        ) : (
          <button
            onClick={() => setRevealedId(topId)}
            className="btn-press flex-1 rounded-2xl bg-gray-100 py-3 text-gray-600"
          >
            뜻 보기
          </button>
        )}
      </div>
      <button
        onClick={() => handleRemove(topId)}
        className="mt-3 text-xs text-gray-300"
        aria-label="이 단어를 단어장에서 삭제"
      >
        이 단어 삭제
      </button>
      <p className="mt-2 hidden text-xs text-gray-300 lg:block">{REVIEW_KEYS_HINT}</p>

      {undoBar}
      {graduationBar}
    </div>
  );
}

// 단어 목록은 세 칸이다(`splitWordbook`): 외우는 중(펼침) · 외운 단어(간격이 설정 기준 이상, 접힘) ·
// 졸업한 단어(외운 뒤 복습에서 설정한 횟수만큼 더 안 단어, 접힘). 외운 단어는 복습에는 계속 나오고,
// 졸업한 단어는 복습에서도 빠진다 — 지우지는 않아서 "다시 외우기"로 되살린다.
function WordList({ entries }: { entries: WordbookEntry[] }) {
  // "다음 복습" 기준 시각 — 렌더마다 Date.now()를 부르지 않게 목록을 열 때 한 번 잡는다.
  const [now] = useState(() => Date.now());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showMature, setShowMature] = useState(false);
  const [showGraduated, setShowGraduated] = useState(false);
  const matureDays = useSettings((s) => s.matureDays);
  const graduationReviews = useSettings((s) => s.graduationReviews);
  const { learning, mature, graduated } = useMemo(
    () => splitWordbook(entries, matureDays),
    [entries, matureDays]
  );
  const toggleExpand = (id: string) => setExpandedId(expandedId === id ? null : id);

  if (learning.length + mature.length + graduated.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center text-gray-400">
        <p>아직 담아둔 단어가 없어요.</p>
        <Link to="/dictionary" className="text-info underline underline-offset-2">
          📖 사전에서 찾기
        </Link>
      </div>
    );
  }

  const sectionButton = (open: boolean, onClick: () => void, label: string, count: number) => (
    <button
      onClick={onClick}
      aria-expanded={open}
      className="mt-6 flex w-full items-center gap-2 rounded-2xl bg-gray-50 px-4 py-2.5 text-left text-sm text-gray-600"
    >
      <span className="flex-1">
        {label} <span className="text-gray-400">{count}</span>
      </span>
      <span className="text-gray-400">{open ? "▲" : "▼"}</span>
    </button>
  );

  return (
    <>
      {learning.length > 0 ? (
        <WordRows entries={learning} now={now} expandedId={expandedId} onToggleExpand={toggleExpand} />
      ) : (
        <p className="mt-10 text-center text-gray-400">지금 외우는 단어를 다 외웠어요! 🎉</p>
      )}

      {mature.length > 0 && (
        <>
          {sectionButton(showMature, () => setShowMature((v) => !v), "✓ 외운 단어", mature.length)}
          {showMature && (
            <>
              <p className="mt-2 px-1 text-xs text-gray-400">
                복습 간격이 {matureDays}일을 넘긴 단어예요.{" "}
                {graduationReviews > 0
                  ? `복습에서 ${graduationReviews}번 더 알면 졸업해요.`
                  : "졸업은 꺼 두었어요."}{" "}
                <Link to="/settings" className="text-info">
                  기준 바꾸기
                </Link>
              </p>
              <WordRows entries={mature} now={now} expandedId={expandedId} onToggleExpand={toggleExpand} />
            </>
          )}
        </>
      )}

      {graduated.length > 0 && (
        <>
          {sectionButton(showGraduated, () => setShowGraduated((v) => !v), "🎓 졸업한 단어", graduated.length)}
          {showGraduated && <GraduatedList entries={graduated} />}
        </>
      )}
    </>
  );
}

/** 졸업한 단어 — 복습에 안 나온다. 다시 외우려면 "다시 외우기"(일정은 처음부터). */
function GraduatedList({ entries }: { entries: WordbookEntry[] }) {
  const wordLink = useWordLink();
  const ungraduate = useWordbookStore((s) => s.ungraduate);
  const showFurigana = useWordbookView((s) => s.showFurigana);
  return (
    <>
      <p className="mt-2 px-1 text-xs text-gray-400">복습에 더는 나오지 않아요. 다시 외우려면 꺼내세요.</p>
      <ul className="mt-2 flex flex-col gap-2">
        {entries.map((entry) => {
          const word = findWordById(entry.wordId);
          if (!word) return null;
          return (
            <li
              key={entry.wordId}
              className="flex items-center gap-2 rounded-2xl border-2 border-gray-100 bg-white p-3"
            >
              <Link {...wordLink(word.id)} className="min-w-0 flex-1">
                <span className="font-ja text-lg">{headwordDisplay(word).main}</span>
                {(showFurigana || headwordDisplay(word).kanaReason) && headwordDisplay(word).sub && (
                  <span className="ml-2 font-ja text-sm text-gray-400">{headwordDisplay(word).sub}</span>
                )}
                <span className="ml-2 truncate text-sm text-gray-500">{displayMeaning(word)}</span>
              </Link>
              <button
                onClick={() => ungraduate(entry.wordId)}
                className="shrink-0 rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500"
              >
                다시 외우기
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function WordRows({
  entries,
  now,
  expandedId,
  onToggleExpand,
}: {
  entries: WordbookEntry[];
  now: number;
  expandedId: string | null;
  onToggleExpand: (wordId: string) => void;
}) {
  const wordLink = useWordLink();
  const groups = useWordbookStore((s) => s.groups);
  const removeWord = useWordbookStore((s) => s.removeWord);
  const showFurigana = useWordbookView((s) => s.showFurigana);
  // 넓은 화면은 표다 — 카드 목록 그대로면 한 줄에 단어 하나가 900px을 차지하고 뜻도 안 보였다.
  // 뜻·급수·다음 복습을 한눈에 훑어 "뭘 아직 모르지?"를 가려내는 화면이 된다.
  const isWide = useMediaQuery(WIDE_SCREEN_QUERY);

  if (isWide) {
    return (
      <WordTable
        entries={entries}
        now={now}
        expandedId={expandedId}
        onToggleExpand={onToggleExpand}
      />
    );
  }

  return (
    <ul className="mt-4 flex flex-col gap-2">
      {entries.map((entry) => {
        const word = findWordById(entry.wordId);
        if (!word) return null;
        const isExpanded = expandedId === entry.wordId;

        return (
          <li key={entry.wordId} className="rounded-2xl border-2 border-gray-100 bg-white p-3">
            <div className="flex items-center gap-2">
              {entry.mastered && <span className="text-primary">✓</span>}
              <Link {...wordLink(word.id)} className="flex-1">
                <span className="font-ja text-lg">{headwordDisplay(word).main}</span>
                {(showFurigana || headwordDisplay(word).kanaReason) && headwordDisplay(word).sub && (
                  <span className="ml-2 font-ja text-sm text-gray-400">{headwordDisplay(word).sub}</span>
                )}
              </Link>
              <button
                onClick={() => onToggleExpand(entry.wordId)}
                className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500"
              >
                그룹
              </button>
              <button
                onClick={() => removeWord(entry.wordId)}
                className={dangerChipClass}
                aria-label="단어장에서 삭제"
              >
                삭제
              </button>
            </div>

            {entry.groupIds.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1 pl-6">
                {entry.groupIds
                  .map((id) => groups.find((g) => g.id === id))
                  .filter((g): g is NonNullable<typeof g> => Boolean(g))
                  .map((g) => (
                    <span key={g.id} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                      {g.name}
                    </span>
                  ))}
              </div>
            )}

            {isExpanded && <GroupPicker entry={entry} />}
          </li>
        );
      })}
    </ul>
  );
}

/** 단어 하나의 그룹 넣고 빼기(목록의 "그룹" 버튼을 누르면 펼쳐진다). 카드 목록과 표가 같이 쓴다. */
function GroupPicker({ entry }: { entry: WordbookEntry }) {
  const groups = useWordbookStore((s) => s.groups);
  const setWordGroups = useWordbookStore((s) => s.setWordGroups);
  return (
    <div className="mt-2 flex flex-wrap gap-1 border-t border-gray-100 pt-2">
      {groups.length === 0 ? (
        <p className="text-xs text-gray-300">그룹이 없습니다. 위에서 그룹을 먼저 만들어보세요.</p>
      ) : (
        groups.map((g) => {
          const active = entry.groupIds.includes(g.id);
          return (
            <button
              key={g.id}
              onClick={() =>
                setWordGroups(
                  entry.wordId,
                  active ? entry.groupIds.filter((id) => id !== g.id) : [...entry.groupIds, g.id]
                )
              }
              className={`rounded-full px-2 py-0.5 text-xs ${
                active ? "bg-primary text-white" : "bg-gray-100 text-gray-500"
              }`}
            >
              {g.name}
            </button>
          );
        })
      )}
    </div>
  );
}

/** 넓은 화면의 단어 목록 — 단어 · 뜻 · 급수 · 다음 복습 · 그룹/삭제. */
function WordTable({
  entries,
  now,
  expandedId,
  onToggleExpand,
}: {
  entries: WordbookEntry[];
  now: number;
  expandedId: string | null;
  onToggleExpand: (wordId: string) => void;
}) {
  const wordLink = useWordLink();
  const groups = useWordbookStore((s) => s.groups);
  const removeWord = useWordbookStore((s) => s.removeWord);
  const showFurigana = useWordbookView((s) => s.showFurigana);
  const columns = "grid grid-cols-[minmax(9rem,14rem)_minmax(0,1fr)_4.5rem_5.5rem_auto] items-center gap-4";

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border-2 border-gray-100 bg-white">
      <div className={`${columns} border-b-2 border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-400`}>
        <span>단어</span>
        <span>뜻</span>
        <span>급수</span>
        <span>다음 복습</span>
        <span className="w-[6.5rem]" />
      </div>
      <ul>
        {entries.map((entry) => {
          const word = findWordById(entry.wordId);
          if (!word) return null;
          const entryGroups = entry.groupIds
            .map((id) => groups.find((g) => g.id === id))
            .filter((g): g is NonNullable<typeof g> => Boolean(g));
          return (
            <li key={entry.wordId} className="border-b border-gray-100 px-4 py-2.5 last:border-b-0 hover:bg-gray-50">
              <div className={columns}>
                <Link {...wordLink(word.id)} className="min-w-0">
                  <span className="font-ja text-lg">
                    {entry.mastered && <span className="mr-1 text-primary">✓</span>}
                    {headwordDisplay(word).main}
                  </span>
                  {(showFurigana || headwordDisplay(word).kanaReason) && headwordDisplay(word).sub && (
                    <span className="ml-2 font-ja text-sm text-gray-400">{headwordDisplay(word).sub}</span>
                  )}
                </Link>
                <div className="min-w-0">
                  <p className="truncate text-sm text-gray-600">{displayMeaning(word)}</p>
                  {entryGroups.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {entryGroups.map((g) => (
                        <span key={g.id} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                          {g.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-xs text-gray-500">{levelLabel(word.jlptLevel)}</span>
                <span className={`text-xs ${isDue(entry.srs, now) ? "text-warning" : "text-gray-400"}`}>
                  {/* 모양이 어긋난 옛 값(백업 등)이면 "NaN일 뒤" 대신 비워 둔다. */}
                  {Number.isFinite(entry.srs?.dueAt) ? formatDueIn(entry.srs.dueAt, now) : "—"}
                </span>
                <div className="flex w-[6.5rem] justify-end gap-1">
                  <button
                    onClick={() => onToggleExpand(entry.wordId)}
                    className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500"
                  >
                    그룹
                  </button>
                  <button
                    onClick={() => removeWord(entry.wordId)}
                    className={dangerChipClass}
                    aria-label="단어장에서 삭제"
                  >
                    삭제
                  </button>
                </div>
              </div>
              {expandedId === entry.wordId && <GroupPicker entry={entry} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function WordbookPage() {
  const entriesMap = useWordbookStore((s) => s.entries);
  const sentenceCount = useSentencebookStore((s) => Object.keys(s.entries).length);
  // 단어/문장 탭, 복습/목록 탭, 그룹 필터는 페이지를 떠나도 유지된다(pageStateStore 주석 참고).
  const tab = useWordbookView((s) => s.tab);
  const setTab = useWordbookView((s) => s.setTab);
  const mode = useWordbookView((s) => s.mode);
  const setMode = useWordbookView((s) => s.setMode);
  const activeGroup = useWordbookView((s) => s.activeGroup);
  const setActiveGroup = useWordbookView((s) => s.setActiveGroup);
  const showFurigana = useWordbookView((s) => s.showFurigana);
  const setShowFurigana = useWordbookView((s) => s.setShowFurigana);

  const allEntries = useMemo(() => Object.values(entriesMap), [entriesMap]);
  const filteredEntries = useMemo(
    () =>
      activeGroup === ALL_GROUP
        ? allEntries
        : allEntries.filter((e) => e.groupIds.includes(activeGroup)),
    [allEntries, activeGroup]
  );
  // 졸업한 단어는 복습·활용 연습·단어 개수에서 빠진다(목록의 "졸업한 단어" 칸에만 있다).
  const studyingEntries = useMemo(() => filteredEntries.filter((e) => !e.graduatedAt), [filteredEntries]);
  const graduatedInGroup = filteredEntries.length - studyingEntries.length;
  const studyingCount = useMemo(() => allEntries.filter((e) => !e.graduatedAt).length, [allEntries]);

  // 지금 보고 있는 그룹의 동사만 활용 연습에 낸다 — 그룹이 곧 "이번에 외우는 단어"다.
  const drillVerbs = useMemo(
    () =>
      studyingEntries
        .map((e) => findWordById(e.wordId))
        .filter((w): w is WordEntry => w !== undefined && isDrillableVerb(w)),
    [studyingEntries]
  );
  const [drillPool, setDrillPool] = useState<WordEntry[] | null>(null);

  // "약한 것 모아 풀기" — 단어장에 없는 단어·한자도 포함한다(문장에서 찾아본 단어, 한자 퀴즈).
  // 목록은 학습자 프로필이 계산한다(weakReview.ts).
  const memoryLoaded = useLearnerMemoryStore((s) => s.loaded);
  const reviewTargets = useLearnerMemoryStore((s) => s.profile.reviewTargets);
  const weakCount = reviewTargetCount(reviewTargets);
  // 열 때의 목록을 붙들고 연다(푸는 동안 맞힌 게 목록에서 빠져도 문제가 사라지지 않게).
  const [weakSnapshot, setWeakSnapshot] = useState<ReviewTargets | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // 대문 "오늘의 학습"의 "약한 것 모아 풀기"는 `?review=weak`로 들어온다. 기록을 다 읽은 뒤에
  // 연다 — 먼저 열면 빈 목록이 잡혀 "풀 게 없어요"가 뜬다. 쿼리는 지워서 새로고침·뒤로가기로
  // 다시 열리지 않게 한다.
  useEffect(() => {
    if (searchParams.get("review") !== "weak" || !memoryLoaded) return;
    setWeakSnapshot(useLearnerMemoryStore.getState().profile.reviewTargets);
    setSearchParams({}, { replace: true });
  }, [searchParams, memoryLoaded, setSearchParams]);
  // 열 때마다 새로 섞도록 리마운트 키를 올린다(한자 퀴즈의 quizSessionId와 같은 방식).
  const [drillSession, setDrillSession] = useState(0);

  // **넓은 화면(lg 이상)은 [왼쪽 도구 칸 | 복습·목록] 2단이다.** 좁은 화면 그대로 늘렸더니 단어/문장 탭이
  // 1,000px 넘는 알약이 되고 복습 카드는 가운데 작게 떠 있었다. 탭·그룹·연습 버튼을 왼쪽에 모으고
  // 오른쪽은 카드나 표만 둔다. 좁은 화면의 순서·모양은 예전 그대로다.
  const isWide = useMediaQuery(WIDE_SCREEN_QUERY);

  const startWordReview = useWordbookReview((s) => s.start);
  // 정원의 물 주기 — 때가 된 단어로 새 세트를 연다. 식물을 골랐으면 그 단어가 첫 카드다.
  function waterGarden(firstId?: string) {
    const due = buildReviewQueue(studyingEntries, Date.now());
    startWordReview(activeGroup, firstId ? [firstId, ...due.filter((id) => id !== firstId)] : due);
    setMode("review");
  }

  // 정원은 단어 칸에만 있다. 문장 칸으로 건너가면 목록을 보여주고, 돌아오면 다시 정원이다.
  const shownMode = tab === "sentence" && mode === "garden" ? "list" : mode;
  const modeTabs = (
    // 복습/목록은 단어 칸과 문장 칸이 같은 값을 쓴다 — 탭을 바꿔도 하던 방식 그대로.
    <SegmentedTabs
      fill={isWide}
      options={[
        { key: "review", label: "복습" },
        { key: "list", label: "목록" },
        ...(tab === "word" ? [{ key: "garden" as const, label: "정원" }] : []),
      ]}
      value={shownMode}
      onChange={setMode}
    />
  );

  const tabTabs = (
    <SegmentedTabs
      className={isWide ? "" : "mt-4"}
      fill
      options={[
        { key: "word", label: "단어", hint: String(studyingCount) },
        { key: "sentence", label: "문장", hint: String(sentenceCount) },
      ]}
      value={tab}
      onChange={setTab}
    />
  );

  // 문장 칸의 ruby, 단어 목록의 읽기, 단어 복습 카드의 후리가나를 함께 켜고 끈다.
  const furiganaToggle = (
    <label className={`flex items-center gap-1 text-xs text-gray-500 ${isWide ? "" : "mt-3 justify-end"}`}>
      <input type="checkbox" checked={showFurigana} onChange={(e) => setShowFurigana(e.target.checked)} />
      후리가나 표시
    </label>
  );

  const practiceButtons = (
    <>
      {weakCount > 0 && (
        <button
          onClick={() => setWeakSnapshot(reviewTargets)}
          className="mt-3 w-full rounded-2xl border-2 border-warning/40 bg-white py-2 text-sm text-gray-700"
        >
          🔁 약한 것 모아 풀기 <span className="text-xs text-gray-400">한자·단어 {weakCount}개</span>
        </button>
      )}
      {drillVerbs.length > 0 && (
        <button
          onClick={() => {
            setDrillSession((n) => n + 1);
            setDrillPool(drillVerbs);
          }}
          className="mt-3 w-full rounded-2xl border-2 border-primary/20 bg-white py-2 text-sm text-primary"
        >
          ✍️ 동사 활용 연습 <span className="text-xs text-gray-400">동사 {drillVerbs.length}개</span>
        </button>
      )}
    </>
  );

  const content =
    tab === "sentence" ? (
      shownMode === "review" ? <SentenceReviewDeck /> : <SentencebookList />
    ) : mode === "review" ? (
      <ReviewDeck
        key={activeGroup}
        group={activeGroup}
        entries={studyingEntries}
        graduatedCount={graduatedInGroup}
      />
    ) : mode === "garden" ? (
      <WordGarden key={activeGroup} entries={filteredEntries} onWater={waterGarden} />
    ) : (
      <WordList entries={filteredEntries} />
    );

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:max-w-6xl lg:px-8">
      {isWide ? (
        <>
          <h2 className="text-2xl text-primary">🗂️ 단어장</h2>
          <div className="mt-4 grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-8">
            <aside className="sticky top-6 flex flex-col gap-3 rounded-3xl border-2 border-primary/10 bg-white p-4 shadow-sm">
              {tabTabs}
              {modeTabs}
              {furiganaToggle}
              {tab === "word" && (
                <div className="border-t border-gray-100 pt-3">
                  <p className="mb-2 text-xs text-gray-400">그룹</p>
                  <GroupChips activeGroup={activeGroup} onSelect={setActiveGroup} />
                  {practiceButtons}
                </div>
              )}
            </aside>
            <div className="min-w-0">{content}</div>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl text-primary">🗂️ 단어장</h2>
            {modeTabs}
          </div>
          {tabTabs}
          {furiganaToggle}
          {tab === "word" && (
            <>
              <div className="mt-4">
                <GroupChips activeGroup={activeGroup} onSelect={setActiveGroup} />
              </div>
              {practiceButtons}
            </>
          )}
          {content}
        </>
      )}

      <ConjugationDrillSheet key={drillSession} pool={drillPool} onClose={() => setDrillPool(null)} />
      {weakSnapshot && (
        <Suspense fallback={null}>
          <WeakReviewSheet targets={weakSnapshot} onClose={() => setWeakSnapshot(null)} />
        </Suspense>
      )}
    </div>
  );
}

export default WordbookPage;
