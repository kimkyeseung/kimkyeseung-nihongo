import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import GardenPlant from "./GardenPlant";
import SpeakButton from "./SpeakButton";
import { useHistoryOverlay } from "../hooks/useHistoryOverlay";
import { useScrollLock } from "../hooks/useScrollLock";
import { useWordLink } from "../hooks/useWordLink";
import { displayMeaning, findWordById } from "../lib/dictionary";
import { headwordDisplay } from "../lib/headwordDisplay";
import { formatDueIn } from "../lib/srs";
import {
  GARDEN_STAGE_LABEL,
  GARDEN_STAGES,
  gardenStage,
  isGrowth,
  needsWater,
  plantLook,
  stageAfterKnowing,
  type GardenStage,
} from "../lib/wordGarden";
import { useGardenSeen, useWordbookView } from "../stores/pageStateStore";
import { useSettings } from "../stores/settingsStore";
import type { WordbookEntry } from "../stores/wordbookStore";
import type { WordEntry } from "../types/dictionary";

/** 한 번에 그리는 식물 수 — 수백 그루가 한꺼번에 흔들리면 폰이 버벅인다. */
const PAGE = 60;

type Plant = { entry: WordbookEntry; word: WordEntry; stage: GardenStage; thirsty: boolean };

/**
 * 단어 정원 — 단어장의 단어가 복습할수록 자란다(`lib/wordGarden.ts`). 보기만 다를 뿐 데이터는 단어장 그대로다.
 * 물 주기 = 복습이다. `onWater(먼저 볼 단어)`가 복습 세트를 연다.
 */
function WordGarden({ entries, onWater }: { entries: WordbookEntry[]; onWater: (firstId?: string) => void }) {
  const [now] = useState(() => Date.now());
  const [limit, setLimit] = useState(PAGE);
  const matureDays = useSettings((s) => s.matureDays);
  const overlay = useHistoryOverlay("garden", "wordbook");
  // 지난번 정원을 본 뒤 자란 식물만 반짝인다. 열 때의 값을 붙들어야 아래에서 갱신해도 반짝임이 안 사라진다.
  const [seenBefore] = useState(() => useGardenSeen.getState().stages);

  const plants = useMemo(
    () =>
      entries
        .flatMap((entry): Plant[] => {
          const word = findWordById(entry.wordId);
          return word
            ? [{ entry, word, stage: gardenStage(entry, matureDays), thirsty: needsWater(entry, now) }]
            : [];
        })
        // 방금 심은 단어가 맨 앞 — 뒤에 두면 새로 담아도 정원이 그대로인 것처럼 보인다.
        .sort((a, b) => b.entry.addedAt - a.entry.addedAt),
    [entries, matureDays, now]
  );

  useEffect(() => {
    useGardenSeen.getState().see(Object.fromEntries(plants.map((p) => [p.entry.wordId, p.stage])));
  }, [plants]);

  if (plants.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-3 text-center text-gray-400">
        <GardenPlant stage="seed" look={plantLook("seed")} className="h-24" />
        <p>아직 심은 단어가 없어요. 단어를 담으면 씨앗이 심겨요.</p>
        <Link to="/dictionary" className="text-info underline underline-offset-2">
          📖 사전에서 찾기
        </Link>
      </div>
    );
  }

  const thirstyCount = plants.filter((p) => p.thirsty).length;
  const counts = GARDEN_STAGES.map((stage) => ({ stage, n: plants.filter((p) => p.stage === stage).length }));
  const opened = plants.find((p) => p.entry.wordId === overlay.value) ?? null;

  return (
    <div className="mt-4">
      <div className="word-garden overflow-hidden rounded-3xl">
        <div className="word-garden-sky relative flex h-24 items-end pb-8 pl-4 pr-16 sm:h-28">
          <p className="break-keep text-sm leading-snug text-gray-700">
            {counts
              .filter((c) => c.n > 0)
              .map((c) => `${GARDEN_STAGE_LABEL[c.stage]} ${c.n}`)
              .join(" · ")}
          </p>
          <span className="word-garden-sun absolute right-5 top-4 h-9 w-9 rounded-full" aria-hidden />
        </div>
        <div className="word-garden-grass relative -mt-5 rounded-t-[2rem] px-2 pb-5 pt-5 sm:px-4">
          {thirstyCount > 0 && (
            <button
              onClick={() => onWater()}
              className="btn-press mx-auto mb-4 block rounded-2xl bg-info px-5 py-2.5 text-white"
              style={{ ["--btn-shadow" as string]: "rgb(0 0 0 / 0.25)" }}
            >
              💧 목마른 단어 {thirstyCount}개 물 주기
            </button>
          )}
          <ul className="grid grid-cols-4 gap-x-1 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(6rem,1fr))]">
            {plants.slice(0, limit).map((p) => {
              const before = seenBefore[p.entry.wordId];
              const grew = before !== undefined && isGrowth(before, p.stage);
              const label = headwordDisplay(p.word).main;
              return (
                <li key={p.entry.wordId}>
                  <button
                    onClick={() => overlay.open(p.entry.wordId)}
                    aria-label={`${label} — ${GARDEN_STAGE_LABEL[p.stage]}${p.thirsty ? ", 물이 필요해요" : ""}${grew ? ", 방금 자랐어요" : ""}`}
                    className="relative flex w-full flex-col items-center rounded-2xl px-1 py-1 transition-transform active:scale-95"
                  >
                    <GardenPlant
                      stage={p.stage}
                      look={plantLook(p.entry.wordId)}
                      className={`h-[5.5rem] w-full sm:h-28 ${grew ? "garden-grew" : ""}`}
                    />
                    {p.thirsty && <span className="absolute bottom-7 right-0.5 text-base">💧</span>}
                    {grew && <span className="absolute bottom-12 left-0.5 text-base">✨</span>}
                    <span className="w-full truncate text-center font-ja text-sm text-gray-800">{label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {plants.length > limit && (
            <button
              onClick={() => setLimit((n) => n + PAGE)}
              className="mx-auto mt-4 block rounded-full bg-white px-4 py-2 text-sm text-gray-600"
            >
              더보기 ({plants.length - limit}개 남음)
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 px-1 text-xs text-gray-400">
        복습에서 「알아요」를 하면 자라요. 복습을 미뤄도 시들지 않아요.
      </p>
      {opened && (
        <PlantSheet
          plant={opened}
          now={now}
          onClose={overlay.close}
          onWater={() => {
            // 시트가 쌓은 방문 기록부터 되돌린다 — 안 그러면 복습 중 뒤로가기가 빈 칸을 한 번 거친다.
            overlay.close();
            onWater(opened.entry.wordId);
          }}
        />
      )}
    </div>
  );
}

function PlantSheet({
  plant: { entry, word, stage, thirsty },
  now,
  onClose,
  onWater,
}: {
  plant: Plant;
  now: number;
  onClose: () => void;
  onWater: () => void;
}) {
  useScrollLock(true);
  const wordLink = useWordLink();
  const showFurigana = useWordbookView((s) => s.showFurigana);
  const matureDays = useSettings((s) => s.matureDays);
  const graduationReviews = useSettings((s) => s.graduationReviews);
  const hw = headwordDisplay(word);
  const next = stageAfterKnowing(entry, { matureDays, graduationReviews });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      data-modal
      role="dialog"
      aria-modal="true"
      aria-label={`${hw.main} 식물`}
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/30 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <div className="word-garden-grass w-28 shrink-0 rounded-2xl p-2">
            <GardenPlant stage={stage} look={plantLook(entry.wordId)} className="w-full" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-ja text-3xl [overflow-wrap:anywhere]">{hw.main}</p>
            {/* 물 줄 때가 된 단어는 뜻을 감춘다 — 보고 나서 복습하면 떠올린 게 아니라 읽은 것이 된다. */}
            {hw.sub && (hw.kanaReason || showFurigana || !thirsty) && (
              <p className="mt-1 font-ja text-gray-500">{hw.sub}</p>
            )}
            {thirsty ? (
              <p className="mt-1 text-sm text-gray-400">뜻은 물을 주면서 떠올려 보세요.</p>
            ) : (
              <p className="mt-1 line-clamp-3 text-gray-700">
                {displayMeaning(word)}
                <SpeakButton text={word.reading || word.word} label="단어 발음 듣기" className="ml-2" />
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-2xl leading-none text-gray-400" aria-label="닫기">
            ×
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
          <p>
            지금은 <b>{GARDEN_STAGE_LABEL[stage]}</b>
            {stage === "tree"
              ? " — 다 자랐어요! 졸업한 단어라 복습에 나오지 않아요."
              : thirsty
                ? " — 물이 필요해요."
                : Number.isFinite(entry.srs.dueAt) && ` — 다음 물 주기: ${formatDueIn(entry.srs.dueAt, now)}`}
          </p>
          {stage !== "tree" && isGrowth(stage, next) && (
            <p className="mt-1">
              다음 복습에서 「알아요」를 하면 <b>{GARDEN_STAGE_LABEL[next]}</b> 단계로 자라요.
            </p>
          )}
        </div>

        {thirsty && (
          <button
            onClick={onWater}
            className="btn-press mt-4 w-full rounded-2xl bg-info py-3 font-bold text-white"
            style={{ ["--btn-shadow" as string]: "rgb(0 0 0 / 0.25)" }}
          >
            💧 물 주기 (복습)
          </button>
        )}
        {/* 시트는 닫지 않고 떠난다 — 뒤로가기로 이 식물에 돌아온다(useHistoryOverlay). */}
        <Link {...wordLink(word.id)} className="mt-3 block rounded-2xl bg-gray-100 py-3 text-center text-gray-600">
          단어 상세 →
        </Link>
      </div>
    </div>,
    document.body
  );
}

export default WordGarden;
