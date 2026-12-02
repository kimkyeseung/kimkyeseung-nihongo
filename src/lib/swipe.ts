// 한자 상세의 좌우 넘기기 판정 — 순수 함수로 떼어 테스트로 고정한다(빡빡하면 "잘 안 넘어간다", 느슨하면 세로
// 스크롤이 글자를 넘긴다. 둘 다 콘솔은 조용하다).

/** 천천히 밀 때 넘기는 가로 거리(px). 예전엔 60이라 휴대폰에서 잘 안 넘어간다는 보고를 받았다. */
export const SWIPE_MIN_DX = 40;
/** 빠르게 튕길 때(플릭)는 이 거리만으로 넘긴다. */
export const FLICK_MIN_DX = 24;
/** 플릭으로 치는 속도(px/ms) */
export const FLICK_MIN_SPEED = 0.35;
/**
 * 가로가 세로의 몇 배를 넘어야 하는지. 예전엔 2배였는데, 엄지로 미는 선은 호를 그려 비스듬해서 자주 걸렸다.
 * 1.2배(약 40° 안쪽)면 세로 스크롤과는 여전히 갈린다.
 */
export const SWIPE_DIRECTION_RATIO = 1.2;

/** 넘길 방향 — 손가락을 왼쪽으로 밀면 다음(1), 오른쪽이면 이전(-1), 아니면 0. */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  if (ax < Math.abs(dy) * SWIPE_DIRECTION_RATIO) return 0;
  const flick = ms > 0 && ax / ms >= FLICK_MIN_SPEED;
  if (ax < (flick ? FLICK_MIN_DX : SWIPE_MIN_DX)) return 0;
  return dx < 0 ? 1 : -1;
}
