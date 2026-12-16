import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SpeakButton from "./SpeakButton";
import { useWordLink } from "../hooks/useWordLink";
import { headwordDisplay } from "../lib/headwordDisplay";
import { loadVocabPool } from "../lib/levelTest/loadData";
import type { VocabPool } from "../lib/levelTest/questions";
import { localDateKey } from "../lib/localDate";
import { shortMeaning } from "../lib/weakReviewQuiz";
import { knownWordIds, pickWordOfDay, wordOfDayCandidates } from "../lib/wordOfDay";
import { XP_REWARDS } from "../lib/xpRewards";
import { useGamificationStore } from "../stores/gamificationStore";
import { recordStudyEvent } from "../stores/learnerMemoryStore";
import { useWordbookStore } from "../stores/wordbookStore";
import type { CurriculumLevelId } from "../types/curriculum";
import type { WordEntry } from "../types/dictionary";

/**
 * 받는 동안과 받은 뒤의 높이를 맞춘다 — "오늘의 학습" 카드 끝에서 늦게 부풀면 아래 줄이 밀린다.
 * 180px = 뜻이 한 줄인 카드의 실측 높이(375px). `TodayPlanCard`의 Suspense 자리표시도 같은 값이다 — 그쪽은
 * 이 파일을 import하면 lazy로 뗀 의미가 없어서 손으로 같은 값을 적었다. 한쪽을 바꾸면 둘 다 고칠 것.
 */
const BOX_CLASS = "mt-3 min-h-45 rounded-2xl border-2 border-gray-100 p-3";

/**
 * 표제어. 가나로 쓰는 단어(下さい → ください, 姪 → めい)는 `headwordDisplay`가 정한 대로 가나로 — 단어장·
 * 단어 상세와 같은 표기여야 한다. 한자로 쓰는 단어는 사전의 후리가나를 위에 단다.
 */
function Headword({ word }: { word: WordEntry }) {
  const hw = headwordDisplay(word);
  if (hw.kanaReason || !word.furigana?.some((f) => f.rt)) return <>{hw.main}</>;
  return (
    <>
      {word.furigana.map((f, i) =>
        f.rt ? (
          <ruby key={i}>
            {f.ruby}
            <rt className="text-sm text-gray-500">{f.rt}</rt>
          </ruby>
        ) : (
          <span key={i}>{f.ruby}</span>
        )
      )}
    </>
  );
}

/**
 * "오늘의 학습" 카드 끝의 **오늘의 단어**. 지금 단원 급수에서 하루 한 단어(`wordOfDay.ts` — LLM 없음).
 *
 * 사전(7.7MB)을 받아야 해서 `TodayPlanCard`가 `lazy()`로 연다 — 대문은 진입 청크라 정적으로 끌어오면 안 된다.
 * 대문은 어차피 사전을 미리 받고 있어서(preloadAssets) 대개 곧바로 뜬다. 못 받으면 조용히 감춘다.
 */
function WordOfDayCard({ level }: { level: CurriculumLevelId | null }) {
  const [pool, setPool] = useState<VocabPool | null>(null);
  const [failed, setFailed] = useState(false);
  // 카드가 뜰 때의 날짜로 고정한다 — 렌더마다 시계를 읽으면 자정을 넘긴 화면에서 단어가 갑자기 바뀐다.
  const [today] = useState(() => localDateKey());
  const entries = useWordbookStore((s) => s.entries);
  const toggleWord = useWordbookStore((s) => s.toggleWord);
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const wordLink = useWordLink();

  useEffect(() => {
    let alive = true;
    loadVocabPool()
      .then((p) => alive && setPool(p))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const known = useMemo(() => knownWordIds(Object.values(entries), today), [entries, today]);
  const word = useMemo(
    () => (pool ? pickWordOfDay(wordOfDayCandidates(pool, level), today, known) : null),
    [pool, level, today, known]
  );

  if (failed) return null;
  if (!pool || !word) {
    return (
      <div className={BOX_CLASS}>
        <p className="text-sm text-gray-400">📅 오늘의 단어를 고르는 중...</p>
      </div>
    );
  }

  const saved = Boolean(entries[word.id]);

  function handleToggleWordbook() {
    if (!word) return;
    // 게이미피케이션 규칙 — 안 담김 → 담김으로 바뀔 때만 XP(WordMeaningDialog·단어 상세와 같다).
    if (!saved) {
      recordProgress(XP_REWARDS.wordAdded);
      recordStudyEvent({ type: "word-added", subject: word.word, level: word.jlptLevel ?? undefined });
    }
    toggleWord(word.id);
  }

  return (
    <section aria-label="오늘의 단어" className={BOX_CLASS}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm text-gray-500">📅 오늘의 단어</h3>
        {word.jlptLevel && (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{word.jlptLevel}</span>
        )}
      </div>

      <div className="mt-1 flex items-end gap-2">
        <p lang="ja" className="font-ja text-3xl leading-tight text-gray-800">
          <Headword word={word} />
        </p>
        {/* 한자 표기 대신 사전의 가나 읽기를 읽힌다 — 음성 엔진이 다른 음으로 읽는 걸 막는다. */}
        <SpeakButton text={word.reading || word.word} label="오늘의 단어 발음 듣기" className="mb-1" />
      </div>
      <p className="mt-1 text-gray-700">{shortMeaning(word)}</p>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={handleToggleWordbook}
          aria-pressed={saved}
          className={`btn-press flex-1 rounded-xl px-3 py-2 text-sm ${
            saved ? "bg-gray-100 text-gray-500" : "bg-primary text-white"
          }`}
          style={{ ["--btn-shadow" as string]: saved ? "rgb(0 0 0 / 0.12)" : "var(--color-primary-dark)" }}
        >
          {saved ? "✓ 단어장에 있어요" : "🗂️ 단어장에 담기"}
        </button>
        <Link
          {...wordLink(word.id)}
          className="btn-press flex-1 rounded-xl border-2 border-gray-100 px-3 py-2 text-center text-sm text-gray-600 hover:border-primary/40"
          style={{ ["--btn-shadow" as string]: "rgb(0 0 0 / 0.08)" }}
        >
          자세히 보기 ›
        </Link>
      </div>
    </section>
  );
}

export default WordOfDayCard;
