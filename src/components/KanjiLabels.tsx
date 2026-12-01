import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useKanjiLabelStore } from "../stores/kanjiLabelStore";
import { useScrollLock } from "../hooks/useScrollLock";
import { useKanjiLearnedToggle } from "../hooks/useKanjiLearnedToggle";
import type { JlptLevel } from "../types/jlpt";
import {
  countByLabel,
  FAVORITE_LABEL,
  KANJI_LABELS,
  labelName,
  labelStyle,
  MAX_LABEL_NAME,
  MAX_LABELS_PER_KANJI,
  type KanjiLabelId,
} from "../lib/kanjiLabels";

// 한자 라벨의 화면 조각들 — 한자 상세(☆·라벨 칩·고르기), 한자 목록(필터 줄·격자 표시), 이름 바꾸기 시트.
// 데이터·규칙은 `lib/kanjiLabels.ts`, 저장은 `kanjiLabelStore`.

const EMPTY: KanjiLabelId[] = [];

/** 격자 칸 모서리의 작은 도형 — 2개까지, 넘치면 +n. */
export function LabelMarks({ kanji }: { kanji: string }) {
  const ids = useKanjiLabelStore((s) => s.byKanji[kanji]) ?? EMPTY;
  if (ids.length === 0) return null;
  const shown = ids.slice(0, 2);
  return (
    <span className="absolute top-1 left-1.5 flex items-center gap-px text-[11px] leading-none" aria-hidden>
      {shown.map((id) => (
        <span key={id} className={labelStyle(id).text}>
          {labelStyle(id).shape}
        </span>
      ))}
      {ids.length > 2 && <span className="text-[10px] text-gray-400">+{ids.length - 2}</span>}
    </span>
  );
}

/** 한자 상세 머리의 ☆ — 가장 흔한 동작(즐겨찾기)을 한 번에. */
export function FavoriteButton({ kanji }: { kanji: string }) {
  const on = useKanjiLabelStore((s) => s.byKanji[kanji]?.includes(FAVORITE_LABEL) ?? false);
  const full = useKanjiLabelStore((s) => (s.byKanji[kanji]?.length ?? 0) >= MAX_LABELS_PER_KANJI);
  const toggle = useKanjiLabelStore((s) => s.toggle);
  const name = useKanjiLabelStore((s) => labelName(FAVORITE_LABEL, s.names));
  const blocked = !on && full;
  return (
    <button
      onClick={() => toggle(kanji, FAVORITE_LABEL)}
      disabled={blocked}
      aria-pressed={on}
      aria-label={on ? `${name}에서 빼기` : `${name}에 넣기`}
      title={blocked ? `라벨은 ${MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요` : undefined}
      className={`h-8 w-8 rounded-full text-xl leading-none hover:bg-gray-100 disabled:opacity-30 ${
        on ? "text-yellow-500" : "text-gray-300"
      }`}
    >
      {on ? "★" : "☆"}
    </button>
  );
}

/**
 * 한자 상세의 라벨 줄 — 붙은 라벨 칩 + 「+ 라벨」(누르면 아래에 8개 고르기가 펼쳐진다).
 * 팝업이 아니라 펼침인 이유: 시트 안이라 포털 위치 잡기가 필요 없고, 손가락으로 연달아 누르기 쉽다.
 */
export function KanjiLabelRow({
  kanji,
  onFilterLabel,
  onManageLabels,
}: {
  kanji: string;
  /** 칩을 누르면 그 라벨로 필터한 목록으로(한자 페이지에서만). 없으면 칩은 누를 수 없다. */
  onFilterLabel?: (id: KanjiLabelId) => void;
  /** 「이름 바꾸기」(한자 페이지에서만) */
  onManageLabels?: () => void;
}) {
  const ids = useKanjiLabelStore((s) => s.byKanji[kanji]) ?? EMPTY;
  const names = useKanjiLabelStore((s) => s.names);
  const toggle = useKanjiLabelStore((s) => s.toggle);
  const [open, setOpen] = useState(false);
  const full = ids.length >= MAX_LABELS_PER_KANJI;
  const rootRef = useRef<HTMLDivElement>(null);

  // 펼친 고르기는 바깥을 누르면 닫는다(사용자 요청). 바깥 누름은 그대로 흘려보낸다 — 옆 버튼·이전/다음을
  // 누르면 고르기가 닫히면서 그 버튼도 눌린다. 안쪽(칩·「+ 라벨」·라벨 칸)은 자기 일을 한다.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="mt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {ids.map((id) => {
          const style = labelStyle(id);
          const content = (
            <>
              <span className={style.text}>{style.shape}</span>
              {labelName(id, names)}
            </>
          );
          const className = `flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs text-gray-600 ${style.chip}`;
          return onFilterLabel ? (
            <button
              key={id}
              onClick={() => onFilterLabel(id)}
              className={`btn-press ${className}`}
              aria-label={`${labelName(id, names)} 라벨이 붙은 한자 보기`}
            >
              {content}
            </button>
          ) : (
            <span key={id} className={className}>
              {content}
            </span>
          );
        })}
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:bg-gray-50"
        >
          {open ? "닫기" : ids.length ? "+ 라벨" : "+ 라벨 붙이기"}
        </button>
      </div>

      {open && (
        <div className="mt-2 rounded-2xl border-2 border-gray-100 bg-gray-50 p-2">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {KANJI_LABELS.map((style) => {
              const on = ids.includes(style.id);
              const blocked = !on && full;
              return (
                <button
                  key={style.id}
                  onClick={() => toggle(kanji, style.id)}
                  disabled={blocked}
                  aria-pressed={on}
                  className={`flex min-w-0 items-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-left text-xs disabled:opacity-40 ${
                    on ? `${style.chip} text-gray-700` : "border-transparent bg-white text-gray-500"
                  }`}
                >
                  <span className={`text-sm ${style.text}`}>{style.shape}</span>
                  <span className="min-w-0 flex-1 truncate">{labelName(style.id, names)}</span>
                  {on && <span className="text-primary">✓</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-gray-400">
            <span>{full ? `라벨은 ${MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요` : `${MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요`}</span>
            {onManageLabels && (
              <button onClick={onManageLabels} className="shrink-0 text-info hover:underline">
                이름 바꾸기 →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 한자 목록의 라벨 필터 줄 — 쓰고 있는 라벨만 개수와 함께(고른 라벨은 0개여도 남긴다). 하나만 고른다.
 * 아무 라벨도 안 썼으면 안내 한 줄.
 */
export function KanjiLabelFilterBar({
  value,
  onChange,
  onManage,
  className = "",
}: {
  value: KanjiLabelId | null;
  onChange: (id: KanjiLabelId | null) => void;
  onManage: () => void;
  className?: string;
}) {
  const byKanji = useKanjiLabelStore((s) => s.byKanji);
  const names = useKanjiLabelStore((s) => s.names);
  const counts = countByLabel(byKanji);
  const used = KANJI_LABELS.filter((l) => counts[l.id] > 0 || l.id === value);

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <span className="shrink-0 text-xs text-gray-400">라벨</span>
      {used.length === 0 ? (
        <p className="min-w-0 flex-1 truncate text-xs text-gray-400">
          한자 상세의 ☆로 {labelName(FAVORITE_LABEL, names)}한 한자가 여기 모여요
        </p>
      ) : (
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5">
          <button
            onClick={() => onChange(null)}
            aria-pressed={value === null}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
              value === null ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-gray-500"
            }`}
          >
            전체
          </button>
          {used.map((style) => {
            const active = value === style.id;
            return (
              <button
                key={style.id}
                onClick={() => onChange(active ? null : style.id)}
                aria-pressed={active}
                className={`flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs ${
                  active ? `${style.chip} border-2 font-bold text-gray-700` : "border-gray-200 bg-white text-gray-500"
                }`}
              >
                <span className={style.text}>{style.shape}</span>
                {labelName(style.id, names)}
                <span className="opacity-60">{counts[style.id]}</span>
              </button>
            );
          })}
        </div>
      )}
      <button
        onClick={onManage}
        className="h-7 w-7 shrink-0 rounded-full text-sm text-gray-400 hover:bg-gray-100"
        aria-label="라벨 이름 바꾸기"
      >
        ✎
      </button>
    </div>
  );
}

/** 화면 가장자리와 팝업 사이 여백 */
const POPOVER_MARGIN = 8;

/**
 * 격자 칸을 길게 눌렀을 때 뜨는 빠른 라벨 고르기. 칸 바로 아래(자리가 없으면 위)에 뜬다.
 *
 * 뒤에 투명한 막을 깔아 **바깥을 누르면 닫히기만** 한다 — 막이 없으면 닫으려고 누른 옆 칸이 상세로 열린다.
 * 막이 화면을 덮으므로 스크롤도 막힌다(그래서 스크롤에 따라 팝업을 옮길 필요가 없다). 페이지 전환의 transform 때문에
 * body로 포털한다(ActionMenu와 같은 이유).
 */
export function LabelQuickPicker({
  kanji,
  level,
  anchor,
  onClose,
}: {
  /** null이면 닫혀 있다 */
  kanji: string | null;
  /** 그 한자의 급수 — 학습 완료 기록에 남긴다 */
  level?: JlptLevel | null;
  /** 누른 칸의 화면 위치 */
  anchor: DOMRect | null;
  onClose: () => void;
}) {
  // 학습 완료도 여기서 바꾼다(사용자 요청) — 한자 상세의 버튼과 같은 훅이라 XP·기록·축하가 같다.
  const learned = useKanjiLearnedToggle(kanji, level);
  const ids = useKanjiLabelStore((s) => (kanji ? s.byKanji[kanji] : undefined)) ?? EMPTY;
  const names = useKanjiLabelStore((s) => s.names);
  const toggle = useKanjiLabelStore((s) => s.toggle);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const full = ids.length >= MAX_LABELS_PER_KANJI;

  // 실제 크기를 재야 화면 밖으로 나가는지 안다 — 재기 전에는 숨겨 둔다(ActionMenu와 같은 방식).
  const measure = (el: HTMLDivElement | null) => {
    if (!el || !anchor || pos) return;
    const { width, height } = el.getBoundingClientRect();
    const below = anchor.bottom + 6;
    const top = below + height > window.innerHeight - POPOVER_MARGIN ? Math.max(POPOVER_MARGIN, anchor.top - height - 6) : below;
    const left = Math.min(
      Math.max(POPOVER_MARGIN, anchor.left + anchor.width / 2 - width / 2),
      window.innerWidth - width - POPOVER_MARGIN
    );
    setPos({ top, left });
  };

  // 새 칸으로 열리면 다시 잰다.
  const [lastKey, setLastKey] = useState<string | null>(null);
  if (kanji !== lastKey) {
    setLastKey(kanji);
    setPos(null);
  }

  useEffect(() => {
    if (!kanji) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
    };
  }, [kanji, onClose]);

  if (!kanji || !anchor) return null;

  return createPortal(
    <>
      {/* pointerdown이 아니라 click으로 닫는다 — 누르는 순간 막이 사라지면 뗄 때의 click이 밑의 칸에 닿아 상세가 열린다. */}
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden />
      <div
        ref={measure}
        role="dialog"
        aria-label={`${kanji} 학습 완료·라벨`}
        className="fixed z-30 w-64 rounded-2xl border-2 border-gray-100 bg-white p-2 shadow-lg"
        style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}
      >
        <div className="flex items-center justify-between px-1 pb-1.5">
          <span className="text-xs text-gray-400">
            <span className="font-ja mr-1 text-base text-gray-700">{kanji}</span>라벨
          </span>
          <span className="text-[11px] text-gray-400">
            {ids.length} / {MAX_LABELS_PER_KANJI}
          </span>
        </div>
        <button
          onClick={learned.toggle}
          aria-pressed={learned.isLearned}
          className={`mb-1.5 flex w-full items-center justify-center gap-1 rounded-xl border-2 py-1.5 text-sm font-bold ${
            learned.isLearned ? "border-primary/40 bg-primary/10 text-primary" : "border-transparent bg-gray-50 text-gray-500"
          }`}
        >
          {learned.isLearned ? "✓ 학습 완료" : "학습 완료로 표시"}
        </button>
        <div className="grid grid-cols-2 gap-1">
          {KANJI_LABELS.map((style) => {
            const on = ids.includes(style.id);
            return (
              <button
                key={style.id}
                onClick={() => toggle(kanji, style.id)}
                disabled={!on && full}
                aria-pressed={on}
                className={`flex min-w-0 items-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-left text-xs disabled:opacity-40 ${
                  on ? `${style.chip} text-gray-700` : "border-transparent bg-gray-50 text-gray-500"
                }`}
              >
                <span className={`text-sm ${style.text}`}>{style.shape}</span>
                <span className="min-w-0 flex-1 truncate">{labelName(style.id, names)}</span>
                {on && <span className="text-primary">✓</span>}
              </button>
            );
          })}
        </div>
        {full && <p className="px-1 pt-1.5 text-[11px] text-gray-400">라벨은 {MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요</p>}
      </div>
    </>,
    document.body
  );
}

/** 라벨 이름 바꾸기 — 8줄. 입력은 Enter·포커스를 잃을 때 저장한다(비우면 기본 이름). */
export function LabelManagerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useScrollLock(open);
  const names = useKanjiLabelStore((s) => s.names);
  const byKanji = useKanjiLabelStore((s) => s.byKanji);
  const setName = useKanjiLabelStore((s) => s.setName);
  const counts = countByLabel(byKanji);

  // 페이지 전환 애니메이션의 transform 때문에 fixed가 뷰포트 기준이 아닐 수 있어 body로 뺀다(ActionMenu와 같은 이유).
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          data-modal
          className="fixed inset-0 z-30 flex items-end justify-center bg-black/30 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="max-h-[85svh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg text-gray-700">라벨 이름</h3>
              <button onClick={onClose} className="text-2xl leading-none text-gray-400" aria-label="닫기">
                ×
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-400">비워 두면 기본 이름으로 돌아가요.</p>
            <ul className="mt-4 space-y-2">
              {KANJI_LABELS.map((style) => (
                <li key={style.id} className="flex items-center gap-2">
                  <span className={`w-6 text-center text-lg ${style.text}`} aria-hidden>
                    {style.shape}
                  </span>
                  <input
                    // 이름이 바깥에서 바뀌면(백업 되돌리기 등) 새 값으로 다시 그린다.
                    key={names[style.id] ?? ""}
                    defaultValue={names[style.id] ?? ""}
                    placeholder={style.defaultName}
                    maxLength={MAX_LABEL_NAME}
                    aria-label={`${style.defaultName} 라벨 이름`}
                    onBlur={(e) => setName(style.id, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                    }}
                    className="font-mixed min-w-0 flex-1 rounded-xl border-2 border-gray-100 bg-white px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <span className="w-10 shrink-0 text-right text-xs text-gray-400">{counts[style.id]}자</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
