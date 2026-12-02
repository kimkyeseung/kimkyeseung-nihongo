import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useKanjiLabelStore } from "../stores/kanjiLabelStore";
import { useScrollLock } from "../hooks/useScrollLock";
import { useKanjiLearnedToggle } from "../hooks/useKanjiLearnedToggle";
import type { JlptLevel } from "../types/jlpt";
import {
  countByLabel,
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

/** 한자 상세 옆 세로 줄의 동그란 버튼 모양 — ☆·복사가 같이 쓴다. */
export const SIDE_BUTTON_CLASS =
  "btn-press flex h-10 w-10 items-center justify-center rounded-full border-2 border-gray-100 bg-white leading-none shadow-sm hover:bg-gray-50 disabled:opacity-30";

/**
 * 한자 상세의 ☆ — 누르면 8개 라벨 고르기가 팝업으로 뜬다(`AnchoredPopover`). 획순 옆 세로 줄에 있다 — 머리에 있을 땐
 * 휴대폰에서 엄지가 너무 멀었다(사용자 요청). 예전엔 ☆(즐겨찾기 토글)와 🏷️(라벨 고르기)가 따로였는데, 즐겨찾기도
 * 라벨 중 하나라 별 하나로 합쳤다(사용자 요청). 라벨이 하나라도 붙으면 ★로 찬다. 붙은 라벨은 왼쪽 줄이 보여준다.
 */
export function LabelPickerButton({
  kanji,
  onManageLabels,
}: {
  kanji: string;
  /** 「이름 바꾸기」(한자 페이지에서만) */
  onManageLabels?: () => void;
}) {
  const ids = useKanjiLabelStore((s) => s.byKanji[kanji]) ?? EMPTY;
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const full = ids.length >= MAX_LABELS_PER_KANJI;
  const close = useCallback(() => setAnchor(null), []);

  // 옆 글자로 넘기면 닫는다 — 팝업이 엉뚱한 글자의 라벨을 들고 있지 않게.
  const [lastKanji, setLastKanji] = useState(kanji);
  if (kanji !== lastKanji) {
    setLastKanji(kanji);
    setAnchor(null);
  }

  return (
    <>
      <button
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget.getBoundingClientRect())}
        aria-expanded={anchor !== null}
        aria-haspopup="dialog"
        aria-label={`즐겨찾기·라벨${ids.length ? ` (${ids.length}개 붙음)` : ""}`}
        title="즐겨찾기·라벨"
        className={`${SIDE_BUTTON_CLASS} text-xl ${ids.length ? "text-yellow-500" : "text-gray-300"}`}
      >
        {ids.length ? "★" : "☆"}
      </button>

      <AnchoredPopover anchor={anchor} onClose={close} label={`${kanji} 라벨`} className="w-72">
        <LabelGrid kanji={kanji} ids={ids} />
        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-gray-400">
          <span>
            {full ? "라벨은 " : ""}
            {MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요
          </span>
          {onManageLabels && (
            <button
              onClick={() => {
                close();
                onManageLabels();
              }}
              className="shrink-0 text-info hover:underline"
            >
              이름 바꾸기 →
            </button>
          )}
        </div>
      </AnchoredPopover>
    </>
  );
}

/**
 * 한자 상세에 붙은 라벨 — 획순 칸 **왼쪽 세로 줄**(오른쪽 ☆·🏷️·📋 줄과 대칭, 사용자 요청). 작은 색 동그라미 +
 * 도형만 그리고 이름은 누르면 뜨는 메뉴 머리에 있다. 없으면 아무것도 안 그린다.
 * 누르면 바로 필터하지 않고 **「이 라벨 한자 보기 / 라벨 떼기」 메뉴**를 띄운다(사용자 요청) — 보기는 한자 페이지에서만.
 */
export function KanjiLabelColumn({
  kanji,
  onFilterLabel,
  className = "",
  style,
}: {
  kanji: string;
  onFilterLabel?: (id: KanjiLabelId) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const ids = useKanjiLabelStore((s) => s.byKanji[kanji]) ?? EMPTY;
  const names = useKanjiLabelStore((s) => s.names);
  const toggle = useKanjiLabelStore((s) => s.toggle);
  const [menu, setMenu] = useState<{ id: KanjiLabelId; anchor: DOMRect } | null>(null);
  const close = useCallback(() => setMenu(null), []);

  // 옆 글자로 넘기면 닫는다.
  const [lastKanji, setLastKanji] = useState(kanji);
  if (kanji !== lastKanji) {
    setLastKanji(kanji);
    setMenu(null);
  }

  if (ids.length === 0) return null;
  const menuStyle = menu && labelStyle(menu.id);
  const menuName = menu && labelName(menu.id, names);
  const item = "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-gray-50";

  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`} style={style}>
      {ids.map((id) => {
        const style = labelStyle(id);
        const name = labelName(id, names);
        const open = menu?.id === id;
        return (
          <button
            key={id}
            onClick={(e) => setMenu(open ? null : { id, anchor: e.currentTarget.getBoundingClientRect() })}
            aria-haspopup="dialog"
            aria-expanded={open}
            title={name}
            aria-label={`${name} 라벨`}
            className={`btn-press flex h-7 w-7 items-center justify-center rounded-full border text-xs leading-none ${style.chip} ${style.text}`}
          >
            {style.shape}
          </button>
        );
      })}

      <AnchoredPopover anchor={menu?.anchor ?? null} onClose={close} label={`${menuName} 라벨`} className="w-48">
        {menu && menuStyle && (
          <>
            <p className="flex items-center gap-1.5 px-3 pt-1 pb-1.5 text-xs text-gray-400">
              <span className={`text-sm ${menuStyle.text}`}>{menuStyle.shape}</span>
              <span className="min-w-0 truncate">{menuName}</span>
            </p>
            {onFilterLabel && (
              <button
                onClick={() => {
                  close();
                  onFilterLabel(menu.id);
                }}
                className={`${item} text-gray-700`}
              >
                🔍 이 라벨 한자 보기
              </button>
            )}
            <button
              onClick={() => {
                close();
                toggle(kanji, menu.id);
              }}
              className={`${item} text-danger`}
            >
              ✕ 라벨 떼기
            </button>
          </>
        )}
      </AnchoredPopover>
    </div>
  );
}

/** 라벨 8칸 — 한자 상세의 팝업과 격자의 빠른 고르기가 같이 쓴다. */
function LabelGrid({ kanji, ids }: { kanji: string; ids: KanjiLabelId[] }) {
  const names = useKanjiLabelStore((s) => s.names);
  const toggle = useKanjiLabelStore((s) => s.toggle);
  const full = ids.length >= MAX_LABELS_PER_KANJI;
  return (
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
          한자 상세의 ☆로 라벨을 붙인 한자가 여기 모여요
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
 * 누른 자리 바로 아래(자리가 없으면 위)에 뜨는 작은 팝업 — 격자 칸의 빠른 고르기와 한자 상세의 「+ 라벨」이 같이 쓴다.
 * 흐름 밖에 뜨므로 열어도 아래 내용이 밀리지 않는다(한자 상세에서 펼침이었을 땐 보던 자리가 움직였다 — 사용자 요청).
 *
 * 뒤에 투명한 막을 깔아 **바깥을 누르면 닫히기만** 한다 — 막이 없으면 닫으려고 누른 옆 칸이 상세로 열린다.
 * 막이 화면을 덮으므로 스크롤도 막힌다(그래서 스크롤에 따라 팝업을 옮길 필요가 없다). 페이지 전환의 transform 때문에
 * body로 포털한다(ActionMenu와 같은 이유). Escape·←/→는 **캡처 단계에서 삼킨다** — 한자 시트도 window의 keydown을
 * 듣고 있어서, 안 막으면 팝업과 시트가 함께 닫히거나 뒤의 글자가 넘어간다.
 */
function AnchoredPopover({
  anchor,
  onClose,
  label,
  className = "w-64",
  children,
}: {
  /** null이면 닫혀 있다 */
  anchor: DOMRect | null;
  onClose: () => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // 실제 크기를 재야 화면 밖으로 나가는지 안다 — 재기 전에는 숨겨 둔다(ActionMenu와 같은 방식).
  const measure = (el: HTMLDivElement | null) => {
    if (!el || !anchor || pos) return;
    const { width, height } = el.getBoundingClientRect();
    const below = anchor.bottom + 6;
    const top =
      below + height > window.innerHeight - POPOVER_MARGIN ? Math.max(POPOVER_MARGIN, anchor.top - height - 6) : below;
    const left = Math.min(
      Math.max(POPOVER_MARGIN, anchor.left + anchor.width / 2 - width / 2),
      window.innerWidth - width - POPOVER_MARGIN
    );
    setPos({ top, left });
  };

  // 새 자리로 열리면 다시 잰다.
  const [lastAnchor, setLastAnchor] = useState<DOMRect | null>(null);
  if (anchor !== lastAnchor) {
    setLastAnchor(anchor);
    setPos(null);
  }

  useEffect(() => {
    if (!anchor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Escape" || e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  if (!anchor) return null;

  return createPortal(
    <>
      {/* pointerdown이 아니라 click으로 닫는다 — 누르는 순간 막이 사라지면 뗄 때의 click이 밑의 칸에 닿아 상세가 열린다. */}
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden />
      <div
        ref={measure}
        role="dialog"
        aria-label={label}
        className={`fixed z-40 rounded-2xl border-2 border-gray-100 bg-white p-2 shadow-lg ${className}`}
        style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}
      >
        {children}
      </div>
    </>,
    document.body
  );
}

/** 격자 칸을 길게 눌렀을 때 뜨는 빠른 고르기 — 학습 완료 + 라벨. */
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
  if (!kanji) return null;

  return (
    <AnchoredPopover anchor={anchor} onClose={onClose} label={`${kanji} 학습 완료·라벨`}>
      <div className="flex items-center justify-between px-1 pb-1.5">
        <span className="text-xs text-gray-400">
          <span className="font-ja mr-1 text-base text-gray-700">{kanji}</span>
          라벨
        </span>
        <span className="text-[11px] text-gray-400">
          {ids.length} / {MAX_LABELS_PER_KANJI}
        </span>
      </div>
      <button
        onClick={learned.toggle}
        aria-pressed={learned.isLearned}
        className={`mb-1.5 flex w-full items-center justify-center gap-1 rounded-xl border-2 py-1.5 text-sm font-bold ${
          learned.isLearned
            ? "border-primary/40 bg-primary/10 text-primary"
            : "border-transparent bg-gray-50 text-gray-500"
        }`}
      >
        {learned.isLearned ? "✓ 학습 완료" : "학습 완료로 표시"}
      </button>
      <LabelGrid kanji={kanji} ids={ids} />
      {ids.length >= MAX_LABELS_PER_KANJI && (
        <p className="px-1 pt-1.5 text-[11px] text-gray-400">라벨은 {MAX_LABELS_PER_KANJI}개까지 붙일 수 있어요</p>
      )}
    </AnchoredPopover>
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

/** 한자 칩 안 위쪽 가운데의 라벨 도형(★●▲…, 8px) — 붙은 라벨을 알린다. 칩이 `relative`여야 한다. */
export function LabelDots({ kanji }: { kanji: string }) {
  const ids = useKanjiLabelStore((s) => s.byKanji[kanji]) ?? EMPTY;
  if (ids.length === 0) return null;
  return (
    <span className="absolute top-0.5 left-1/2 flex -translate-x-1/2 gap-px rounded-full bg-white px-0.5 text-[8px] leading-none" aria-hidden>
      {ids.map((id) => (
        <span key={id} className={labelStyle(id).text}>
          {labelStyle(id).shape}
        </span>
      ))}
    </span>
  );
}
