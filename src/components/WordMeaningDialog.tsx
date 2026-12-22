import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, useNavigationType } from "react-router-dom";
import SpeakButton from "./SpeakButton";
import { getKoreanReadingForWord } from "../lib/kanji";
import { headwordDisplay } from "../lib/headwordDisplay";
import { useWordLink } from "../hooks/useWordLink";
import { translatePos } from "../lib/posTags";
import { XP_REWARDS } from "../lib/xpRewards";
import { useGamificationStore } from "../stores/gamificationStore";
import { recordStudyEvent } from "../stores/learnerMemoryStore";
import { useWordbookStore } from "../stores/wordbookStore";
import type { WordEntry } from "../types/dictionary";
import { useScrollLock } from "../hooks/useScrollLock";

/** 클릭 가능한 문장(ClickableSentence)에서 단어를 탭했을 때 뜻을 보여주는 공용 다이얼로그. */
function WordMeaningDialog({
  word,
  onClose,
  onLeave = onClose,
}: {
  word: WordEntry | null;
  onClose: () => void;
  /** "공부하기"로 단어 상세에 갈 때. 기본은 닫기 — 방문 기록에 실린 다이얼로그는 닫지 않고 둔다(뒤로가기로 돌아온다). */
  onLeave?: () => void;
}) {
  // 떠 있는 동안 뒤쪽 본문의 스크롤을 멈춘다(useScrollLock).
  useScrollLock(word !== null);
  const wordLink = useWordLink();
  const inWordbook = useWordbookStore((s) => (word ? Boolean(s.entries[word.id]) : false));
  const toggleWord = useWordbookStore((s) => s.toggleWord);
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const koreanReading = word ? getKoreanReadingForWord(word.word) : null;
  const hw = word ? headwordDisplay(word) : null;

  // 문장을 읽다 단어를 탭해 뜻을 열어본 것 자체가 "이 단어를 몰랐다"는 신호다 — 단어장
  // 스와이프에는 "모르겠다" 경로가 없어서(왼쪽은 삭제) 지금 이 앱에서 가장 쓸 만한 약점
  // 신호가 이것이다(learnerMemoryDb.ts의 word-looked-up 주석 참고).
  // 단어 상세에서 뒤로 와 다시 뜬 것(POP)은 새로 찾아본 게 아니다 — 세면 약한 단어가 부풀려진다.
  const reopened = useNavigationType() === "POP";
  useEffect(() => {
    if (!word || reopened) return;
    recordStudyEvent({
      type: "word-looked-up",
      subject: word.word,
      detail: word.reading,
      level: word.jlptLevel ?? undefined,
    });
  }, [word, reopened]);

  function handleToggleWordbook() {
    if (!word) return;
    if (!inWordbook) {
      recordProgress(XP_REWARDS.wordAdded); // 추가할 때만 XP 지급
      recordStudyEvent({ type: "word-added", subject: word.word, level: word.jlptLevel ?? undefined });
    }
    toggleWord(word.id);
  }

  return (
    <AnimatePresence>
      {word && (
        <motion.div
          data-modal
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/30 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-ja text-3xl">{hw?.main}</p>
                <p className="mt-1 font-ja text-lg text-gray-500">
                  {hw?.kanaReason && <span className="mr-1 font-sans text-sm text-gray-400">한자 표기</span>}
                  {hw?.kanaReason ? word.word : word.reading}
                  {koreanReading && <span className="ml-2 text-base text-gray-400">({koreanReading})</span>}
                  {/* 한자 표기 대신 사전의 가나 읽기를 읽힌다 — 음성 엔진이 다른 음으로 읽는 걸 막는다. */}
                  <SpeakButton text={word.reading || word.word} label="단어 발음 듣기" className="ml-2" />
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleToggleWordbook}
                  aria-label={inWordbook ? "단어장에서 제거" : "단어장에 추가"}
                  className={`btn-press flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold ${
                    inWordbook ? "bg-gray-100 text-gray-400" : "bg-primary text-white"
                  }`}
                  style={
                    { "--btn-shadow": inWordbook ? "rgb(0 0 0 / 0.15)" : "var(--color-primary-dark)" } as React.CSSProperties
                  }
                >
                  {inWordbook ? "✓" : "🗂️"} 단어장
                </button>
                <button onClick={onClose} className="text-2xl leading-none text-gray-400" aria-label="닫기">
                  ×
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1">
              {word.pos.map((p) => (
                <span key={p} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                  {translatePos(p)}
                </span>
              ))}
            </div>

            {word.koreanMeaning && (
              <p className="mt-2 text-lg text-gray-800">{word.koreanMeaning.join(", ")}</p>
            )}

            <ol className="mt-2 flex flex-col gap-1">
              {word.senses.slice(0, 3).map((sense, i) => (
                <li key={i} className="text-gray-700">
                  {i + 1}. {sense.glosses.join("; ")}
                </li>
              ))}
            </ol>

            <Link
              {...wordLink(word.id)}
              onClick={onLeave}
              className="btn-press mt-5 block w-full rounded-2xl bg-primary py-3 text-center font-bold text-white"
              style={{ "--btn-shadow": "var(--color-primary-dark)" } as React.CSSProperties}
            >
              📖 공부하기
            </Link>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default WordMeaningDialog;
