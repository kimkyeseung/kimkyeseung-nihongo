import { describe, expect, it } from "vitest";
import { swipeDirection } from "./swipe";

describe("swipeDirection", () => {
  it("왼쪽으로 밀면 다음, 오른쪽이면 이전", () => {
    expect(swipeDirection(-50, 0, 400)).toBe(1);
    expect(swipeDirection(50, 0, 400)).toBe(-1);
  });

  it("엄지로 비스듬히 민 선도 넘긴다 (예전 2배 기준에서는 안 넘어갔다)", () => {
    expect(swipeDirection(-60, 35, 300)).toBe(1);
  });

  it("짧아도 빠르게 튕기면 넘긴다", () => {
    expect(swipeDirection(-30, 5, 60)).toBe(1);
    expect(swipeDirection(-30, 5, 400)).toBe(0);
  });

  it("세로 스크롤은 넘기지 않는다", () => {
    expect(swipeDirection(-30, 200, 300)).toBe(0);
    expect(swipeDirection(-50, 50, 200)).toBe(0);
  });

  it("탭(거의 안 움직임)은 넘기지 않는다", () => {
    expect(swipeDirection(-5, 2, 30)).toBe(0);
  });
});
