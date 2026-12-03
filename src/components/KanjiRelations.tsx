import { getKanjiEntry } from "../lib/kanji";
import { radicalFormsOf, relationsFor, useKanjiStructureData } from "../lib/kanjiRelations";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { CharChip } from "./CharChip";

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

export default KanjiRelations;
