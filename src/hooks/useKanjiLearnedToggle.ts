import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { useGamificationStore } from "../stores/gamificationStore";
import { useConfettiStore } from "../stores/confettiStore";
import { recordStudyEvent } from "../stores/learnerMemoryStore";
import { XP_REWARDS } from "../lib/xpRewards";
import type { JlptLevel } from "../types/jlpt";

/**
 * 한자 학습 완료 토글 — 한자 상세와 격자의 길게 누르기 팝업이 같이 쓴다. 두 자리가 XP·학습 기록·축하를
 * 따로 들고 있으면 한쪽만 고쳐 어긋난다. 게이미피케이션 규칙대로 **안 됨 → 됨일 때만** XP·기록·축하.
 */
export function useKanjiLearnedToggle(kanji: string | null, level: JlptLevel | null | undefined) {
  const isLearned = useKanjiProgressStore((s) => (kanji ? s.learned.includes(kanji) : false));
  const toggleLearned = useKanjiProgressStore((s) => s.toggleLearned);
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const celebrate = useConfettiStore((s) => s.celebrate);

  function toggle() {
    if (!kanji) return;
    if (!isLearned) {
      recordProgress(XP_REWARDS.kanjiLearned);
      if (level) recordStudyEvent({ type: "kanji-learned", subject: kanji, level });
      celebrate();
    }
    toggleLearned(kanji);
  }

  return { isLearned, toggle };
}
