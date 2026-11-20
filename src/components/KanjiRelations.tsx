import { getKanjiEntry } from "../lib/kanji";
import { radicalFormsOf, relationsFor, useKanjiStructureData } from "../lib/kanjiRelations";
import type { KanjiRadicalsData } from "../lib/kanjiRelations";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";

/**
 * 한자 상세의 "비슷하게 생긴 한자 / 들어 있는 한자 / 부수로 쓸 때 / 이 한자가 들어간 한자" 칩.
 * 누르면 그 글자로 상세가 바뀐다(`onSelect`) — 부수(亻·艹…)면 부수 상세(`RadicalDetail`)로.
 * kanji-relations.json·kanji-radicals.json을 동적으로 받으므로 `<Suspense>` 안에서 그릴 것.
 */
function KanjiRelations({ kanji, onSelect }: { kanji: string; onSelect: (char: string) => void }) {
  const { relations, radicals } = useKanjiStructureData();
  const learned = useKanjiProgressStore((s) => s.learned);
  const known = (c: string) => getKanjiEntry(c) !== undefined || radicals[c] !== undefined;
  const { similar, parts, usedIn } = relationsFor(relations, kanji, known);
  const forms = radicalFormsOf(radicals, kanji);

  const rows: { label: string; chars: string[] }[] = [
    { label: "비슷하게 생긴 한자", chars: similar },
    { label: "들어 있는 한자·부수", chars: parts },
    { label: "부수로 쓸 때의 모양", chars: forms },
    { label: "이 한자가 들어간 한자", chars: usedIn },
  ].filter((r) => r.chars.length > 0);
  if (rows.length === 0) return null;

  return (
    <div className="mt-4 flex flex-col gap-3">
      {rows.map((row) => (
        <div key={row.label}>
          <p className="mb-1 text-sm text-gray-400">{row.label}</p>
          <div className="flex flex-wrap gap-2">
            {row.chars.map((c) => (
              <CharChip key={c} char={c} radicals={radicals} learned={learned} onSelect={onSelect} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 한자 칩 하나 — 한자면 한국 한자음과 학습 완료 표시, 부수면 "부수" 꼬리표. 부수 상세에서도 쓴다. */
export function CharChip({
  char,
  radicals,
  learned,
  onSelect,
}: {
  char: string;
  radicals: KanjiRadicalsData;
  learned: string[];
  onSelect: (char: string) => void;
}) {
  const entry = getKanjiEntry(char);
  const radical = entry ? undefined : radicals[char];
  if (!entry && !radical) return null;
  const reading = entry ? entry.koreanReading[0] : radical?.k;
  return (
    <button
      onClick={() => onSelect(char)}
      aria-label={`${radical ? "부수" : "한자"} ${char} 보기`}
      className="btn-press flex items-center gap-1 rounded-2xl border-2 border-gray-100 bg-white px-2.5 py-1 shadow-sm"
    >
      <span className="font-ja text-xl">{char}</span>
      {reading && <span className="text-xs text-gray-500">{reading}</span>}
      {radical && <span className="rounded-full bg-accent/15 px-1.5 text-[10px] text-accent">부수</span>}
      {entry && learned.includes(char) && <span className="text-xs text-primary">✓</span>}
    </button>
  );
}

export default KanjiRelations;
