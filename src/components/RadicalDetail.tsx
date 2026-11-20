import { getKanjiEntry } from "../lib/kanji";
import { RADICAL_POSITION_LABEL, useKanjiStructureData } from "../lib/kanjiRelations";
import { useKanjiProgressStore } from "../stores/kanjiProgressStore";
import { JLPT_LEVELS } from "../types/jlpt";
import { CharChip } from "./KanjiRelations";

/**
 * 부수 상세 — 亻·氵·艹·⻌처럼 앱 한자 목록에는 없지만 한자의 부수로 쓰이는 모양(사용자 요청).
 * 한자 상세(`KanjiDetail`)와 같은 자리(시트·넓은 화면 패널)에 그린다. 보여주는 것은 전부 데이터다:
 * 원래 글자·자리(KanjiVG), 뜻·한국 한자음·부수 번호(KANJIDIC2), 이 부수가 들어간 한자(KanjiVG 부품 구조).
 * kanji-radicals.json을 동적으로 받으므로 `<Suspense>` 안에서 그릴 것.
 */
function RadicalDetail({
  char,
  onSelect,
  onClose,
}: {
  char: string;
  /** 원래 글자나 들어간 한자를 눌렀을 때 — 한자 상세로 간다. */
  onSelect: (char: string) => void;
  /** 없으면 닫기 버튼을 그리지 않는다(넓은 화면의 패널). */
  onClose?: () => void;
}) {
  const { radicals } = useKanjiStructureData();
  const learned = useKanjiProgressStore((s) => s.learned);
  const info = radicals[char];

  const header = (
    <div className="flex items-center justify-between">
      <span className="rounded-full bg-accent/15 px-3 py-1 text-sm text-accent">부수</span>
      {onClose && (
        <button onClick={onClose} className="text-2xl leading-none text-gray-400" aria-label="닫기">
          ×
        </button>
      )}
    </div>
  );

  if (!info) {
    return (
      <div>
        {header}
        <p className="mt-6 text-center text-gray-400">「{char}」에 대한 정보가 없어요.</p>
      </div>
    );
  }

  const original = info.o ? getKanjiEntry(info.o) : undefined;
  const position = info.pos ? RADICAL_POSITION_LABEL[info.pos] : undefined;
  // 들어간 한자를 급수별로 묶는다 — 많은 부수는 100자가 넘어서(氵 115) 한 덩어리로 늘어놓으면 찾기 어렵다.
  const used = [...info.u];
  const byLevel = JLPT_LEVELS.map((level) => ({
    level,
    chars: used.filter((c) => getKanjiEntry(c)?.jlptLevel === level),
  })).filter((g) => g.chars.length > 0);

  return (
    <div>
      {header}

      <div className="mt-3 flex items-center gap-5">
        <span className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-gray-50 font-ja text-7xl">
          {char}
        </span>
        <div className="min-w-0 text-sm">
          {info.o && (
            <p className="text-gray-500">
              원래 글자{" "}
              {original ? (
                <button onClick={() => onSelect(info.o!)} className="font-ja text-lg text-info underline">
                  {info.o}
                </button>
              ) : (
                <span className="font-ja text-lg text-gray-700">{info.o}</span>
              )}
            </p>
          )}
          {position && <p className="mt-1 text-gray-500">자리 · {position}</p>}
          {info.k && <p className="mt-1 text-gray-500">한국 한자음 · {info.k}</p>}
          {info.n && <p className="mt-1 text-gray-400">강희 부수 {info.n}번</p>}
        </div>
      </div>

      {(info.m || info.om) && (
        <div className="mt-4 text-gray-600">
          {info.m && <p>{info.m.join(", ")}</p>}
          {info.om && (
            <p className={info.m ? "mt-1 text-sm text-gray-400" : ""}>
              {info.m ? `원래 글자 ${info.o}: ` : ""}
              {info.om.join(", ")}
            </p>
          )}
        </div>
      )}

      <div className="mt-5">
        <p className="mb-1 text-sm text-gray-400">이 부수가 들어간 한자 {used.length}자</p>
        <div className="flex flex-col gap-3">
          {byLevel.map(({ level, chars }) => (
            <div key={level}>
              <p className="mb-1 text-xs text-gray-400">{level}</p>
              <div className="flex flex-wrap gap-2">
                {chars.map((c) => (
                  <CharChip key={c} char={c} radicals={radicals} learned={learned} onSelect={onSelect} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default RadicalDetail;
