import { getKanjiEntry } from "../lib/kanji";
import { shortKoreanLabel } from "../lib/kanjiHun";
import type { KanjiRadicalsData } from "../lib/kanjiRelations";
import { useKanjiLabelStore } from "../stores/kanjiLabelStore";
import { LabelDots } from "./KanjiLabels";

const NO_RADICALS: KanjiRadicalsData = {};

/**
 * 한자 칩 하나 — 한자면 한국 한자음·학습 완료(✓)·붙은 라벨 도형, 부수면 "부수" 꼬리표.
 * 한자 상세의 관계 칩·부수 상세·단어/검색어의 한자 칩(`KanjiChips`)이 모두 이걸 쓴다 — 한 자리만 고치면 어긋난다
 * (라벨 도형이 사전의 한자 칩에만 빠져 있었다). 부수를 안 다루는 자리는 `radicals`를 생략한다.
 */
export function CharChip({
  char,
  radicals = NO_RADICALS,
  learned,
  onSelect,
}: {
  char: string;
  radicals?: KanjiRadicalsData;
  learned: string[];
  onSelect: (char: string) => void;
}) {
  // 라벨 도형이 칩 안 위쪽에 들어가므로, 그 칩만 내용을 4px 내린다(높이는 그대로 — py-1 → pt-2 pb-0).
  const labeled = useKanjiLabelStore((s) => (s.byKanji[char]?.length ?? 0) > 0);
  const entry = getKanjiEntry(char);
  const radical = entry ? undefined : radicals[char];
  if (!entry && !radical) return null;
  // 한자는 첫 훈음(目 눈 목 / 日 날 일 — 비슷한 한자를 뜻으로 가른다), 부수는 한국 한자음.
  const reading = entry ? shortKoreanLabel(entry) : radical?.k;
  // ✓가 붙으면 칩이 넓어지므로 오른쪽 여백을 4px 줄인다.
  const done = entry !== undefined && learned.includes(char);
  return (
    <button
      onClick={() => onSelect(char)}
      aria-label={`${radical ? "부수" : "한자"} ${char} 보기`}
      className={`btn-press relative flex items-center gap-1 rounded-2xl border-2 border-gray-100 bg-white pl-2.5 shadow-sm ${entry && labeled ? "pt-2 pb-0" : "py-1"} ${done ? "pr-1.5" : "pr-2.5"}`}
    >
      <span className="font-ja text-xl">{char}</span>
      {reading && <span className="text-xs text-gray-500">{reading}</span>}
      {radical && <span className="rounded-full bg-accent/15 px-1.5 text-[10px] text-accent">부수</span>}
      {done && <span className="text-xs text-primary">✓</span>}
      {entry && <LabelDots kanji={char} />}
    </button>
  );
}
