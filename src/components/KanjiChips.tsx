import { kanjiInText } from "../lib/kanji";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { useHistoryOverlay } from "../hooks/useHistoryOverlay";
import KanjiDetailSheet from "./KanjiDetailSheet";
import { CharChip } from "./CharChip";

/**
 * 단어(또는 검색어)에 든 한자를 칩으로 늘어놓고, 누르면 **한자 페이지와 같은 상세 시트**를 연다.
 *
 * 사전에서 찾은 한자가 한자 페이지와 이어지지 않는다는 보고를 받고 만들었다 — 예전엔 단어 상세에서
 * 한자를 볼 길이 없어서, 획순을 보거나 학습 완료로 표시하려면 한자 탭으로 가서 급수를 골라 다시
 * 찾아야 했다. 시트가 같으니 학습 완료(✓)도 한자 페이지와 같은 저장소(`kanjiProgressStore`)에
 * 남고 XP 규칙도 그대로다. 칩 모양은 한자 상세의 관계 칩과 같은 `CharChip`이다(라벨 도형·✓가 한 곳에서 온다).
 *
 * 시트는 **방문 기록에 실린다**(`useHistoryOverlay`). 예전엔 로컬 state라, 단어 상세에서 한자를 연 채
 * 뒤로가기를 누르면 시트가 아니라 단어 상세째 닫혀 사전으로 떨어졌다(실제로 보고받았다).
 */
function KanjiChips({
  text,
  scope,
  className = "",
}: {
  text: string;
  /** 이 칩 줄의 자리 이름(useHistoryOverlay) — 사전은 검색어 칩과 단어 패널의 칩이 한 화면에 같이 있다. */
  scope: string;
  className?: string;
}) {
  const overlay = useHistoryOverlay("kanji-chip", scope);
  const learned = useKanjiProgressStore((s) => s.learned);
  const entries = kanjiInText(text);
  if (entries.length === 0) return null;

  return (
    <>
      <div className={`flex flex-wrap gap-2 ${className}`}>
        {entries.map((k) => (
          <CharChip key={k.kanji} char={k.kanji} learned={learned} onSelect={overlay.open} />
        ))}
      </div>
      <KanjiDetailSheet
        char={overlay.value}
        onClose={overlay.close}
        // 활용 단어로 떠날 때는 닫지 않는다(useSentenceDialogs와 같은 이유) — 뒤로가기로 돌아온다.
        onLeave={() => {}}
        onSelectChar={overlay.open}
      />
    </>
  );
}

export default KanjiChips;
