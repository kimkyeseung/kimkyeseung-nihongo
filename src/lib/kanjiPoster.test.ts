import { describe, expect, it } from "vitest";
import {
  canUse,
  colorDistance,
  contrast,
  makeColors,
  POSTER_EFFECTS,
  posterTextStyle,
  rerollStyle,
  rollStyles,
} from "./kanjiPoster";
import { KANJI_TYPEFACES, SURPRISE_TYPEFACES } from "./kanjiTypefaces";

// 무작위라 안 읽히는 색이 섞여도 어쩌다 한 번만 보이고 콘솔은 조용하다 — 많이 뽑아 본다.
// 시드를 고정해 실패하면 같은 색으로 다시 볼 수 있게 한다.
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("서체 카드 꾸밈", () => {
  it("만들어 낸 색은 늘 읽히고, 좀처럼 반복되지 않는다", () => {
    const random = seeded(1);
    const seen = new Set<string>();
    for (let n = 0; n < 3000; n++) {
      const { bg, ink, pop } = makeColors(random);
      for (const c of [bg, ink, pop]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(bg, ink), `${bg}/${ink}`).toBeGreaterThanOrEqual(3.5);
      expect(contrast(bg, pop), `${bg}/${pop}`).toBeGreaterThanOrEqual(3);
      expect(contrast(ink, pop), `${ink}/${pop}`).toBeGreaterThanOrEqual(1.5);
      seen.add(bg + ink + pop);
    }
    expect(seen.size).toBeGreaterThan(2950);
  });

  it("한 번에 뜨는 카드끼리 바탕색이 확실히 다르고, 못 쓰는 효과가 섞이지 않는다", () => {
    const random = seeded(2);
    for (let n = 0; n < 200; n++) {
      const faces = [...KANJI_TYPEFACES, SURPRISE_TYPEFACES[n % SURPRISE_TYPEFACES.length]];
      const styles = rollStyles(faces, random);
      styles.forEach((s, i) => {
        expect(canUse(s.effect, s.colors, faces[i])).toBe(true);
        for (const other of styles.slice(i + 1)) {
          expect(colorDistance(s.colors.bg, other.colors.bg)).toBeGreaterThan(80);
        }
      });
    }
  });

  it("다시 뽑으면 색도 효과도 바뀌고 다른 카드와 안 겹친다", () => {
    const random = seeded(3);
    for (let n = 0; n < 200; n++) {
      const styles = rollStyles(KANJI_TYPEFACES, random);
      const next = rerollStyle(styles, 2, KANJI_TYPEFACES[2], random);
      for (const s of styles) expect(colorDistance(s.colors.bg, next.colors.bg)).toBeGreaterThan(80);
      expect(next.effect).not.toBe(styles[2].effect);
    }
  });

  it("투명 글자는 무늬가 채워진 효과뿐이다 — 아니면 글자가 사라진다", () => {
    for (const effect of POSTER_EFFECTS) {
      const css = posterTextStyle({ colors: makeColors(seeded(4)), effect, angle: 30, size: 0.5 });
      expect(css.color === "transparent").toBe(css.backgroundImage !== undefined);
    }
  });
});
