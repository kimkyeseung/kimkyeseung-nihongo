import { useEffect, useRef } from "react";

/** 이만큼 누르고 있으면 길게 누른 것이다. 시스템 길게 누르기(약 500ms)와 비슷하게. */
export const LONG_PRESS_MS = 450;
/** 손가락이 이만큼 움직이면 스크롤로 보고 취소한다. */
const MOVE_TOLERANCE_PX = 8;

/**
 * 길게 누르기(터치·마우스 공통) + 마우스 오른쪽 클릭. 핸들러를 요소에 펼쳐 붙인다.
 *
 * - **움직이면 취소한다** — 격자를 스크롤하려고 손가락을 댄 것을 길게 누르기로 읽으면 안 된다.
 * - 길게 누른 뒤 손을 떼면 브라우저가 click을 하나 더 보낸다. 그대로 두면 누른 칸이 **열려 버린다** —
 *   `onClickCapture`가 그 한 번을 삼킨다.
 * - 모바일의 길게 누르기 기본 동작(문맥 메뉴·글자 선택·iOS 미리보기)은 `onContextMenu`와, 부르는 쪽 CSS
 *   (`select-none` + `-webkit-touch-callout: none`)가 막는다. 데스크톱에서는 오른쪽 클릭이 같은 일을 한다.
 */
export function useLongPress<T>(onLongPress: (target: T, el: HTMLElement) => void) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }

  useEffect(() => cancel, []);

  return (target: T) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      // 오른쪽 버튼은 contextmenu가 맡는다.
      if (e.pointerType === "mouse" && e.button !== 0) return;
      cancel();
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      const el = e.currentTarget;
      timer.current = window.setTimeout(() => {
        timer.current = null;
        fired.current = true;
        navigator.vibrate?.(10);
        callback.current(target, el);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
      e.preventDefault();
      // 터치의 길게 누르기도 contextmenu를 보낸다 — 타이머가 이미 열었으면 두 번 열지 않는다.
      if (fired.current || timer.current !== null) return;
      cancel();
      callback.current(target, e.currentTarget);
    },
  });
}
