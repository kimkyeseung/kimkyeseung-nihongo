import { getKanjiEntry } from "../lib/kanji";
import { relationsFor, useKanjiRelationsData } from "../lib/kanjiRelations";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import type { KanjiEntry } from "../types/kanji";

const known = (c: string) => getKanjiEntry(c) !== undefined;

/**
 * 한자 상세의 "비슷하게 생긴 한자 / 들어 있는 한자 / 이 한자가 들어간 한자" 칩.
 * 누르면 그 글자로 상세가 바뀐다(`onSelect`). kanji-relations.json을 동적으로 받으므로
 * `<Suspense>` 안에서 그릴 것.
 */
function KanjiRelations({ kanji, onSelect }: { kanji: string; onSelect: (entry: KanjiEntry) => void }) {
  const data = useKanjiRelationsData();
  const learned = useKanjiProgressStore((s) => s.learned);
  const { similar, parts, usedIn } = relationsFor(data, kanji, known);

  const rows: { label: string; chars: string[] }[] = [
    { label: "비슷하게 생긴 한자", chars: similar },
    { label: "들어 있는 한자", chars: parts },
    { label: "이 한자가 들어간 한자", chars: usedIn },
  ].filter((r) => r.chars.length > 0);
  if (rows.length === 0) return null;

  return (
    <div className="mt-4 flex flex-col gap-3">
      {rows.map((row) => (
        <div key={row.label}>
          <p className="mb-1 text-sm text-gray-400">{row.label}</p>
          <div className="flex flex-wrap gap-2">
            {row.chars.map((c) => {
              const entry = getKanjiEntry(c);
              if (!entry) return null;
              return (
                <button
                  key={c}
                  onClick={() => onSelect(entry)}
                  aria-label={`한자 ${c} 보기`}
                  className="btn-press flex items-center gap-1 rounded-2xl border-2 border-gray-100 bg-white px-2.5 py-1 shadow-sm"
                >
                  <span className="font-ja text-xl">{c}</span>
                  {entry.koreanReading[0] && <span className="text-xs text-gray-500">{entry.koreanReading[0]}</span>}
                  {learned.includes(c) && <span className="text-xs text-primary">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export default KanjiRelations;
