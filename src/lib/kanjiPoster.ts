// 「서체 보기」 카드의 꾸밈 — 타이포 포스터처럼 색과 글자 효과를 카드마다 무작위로 입힌다(사용자 요청).
// 획 모양을 보는 화면이라 **읽히는 것만** 둔다: 색 대비는 테스트가 막고, 기울이거나 찌그러뜨리는 효과는 넣지 않는다.
import type { CSSProperties } from "react";
import type { KanjiTypeface } from "./kanjiTypefaces";

/** bg 배경 · ink 글자 · pop 효과에 쓰는 셋째 색. 화면 모드·강조색과 상관없는 색이라 hex를 쓴다. */
export type PosterColors = { bg: string; ink: string; pop: string };

export const POSTER_EFFECTS = [
  "plain",
  "outline",
  "sticker",
  "extrude",
  "gradient",
  "stripes",
  "dots",
  "glow",
  "balloon",
] as const;
export type PosterEffect = (typeof POSTER_EFFECTS)[number];

type PosterFace = Pick<KanjiTypeface, "busy" | "noOutline">;

/** 효과의 결 — 같은 효과라도 방향·굵기가 매번 다르게. angle은 도(0~360), size는 0~1. */
export type PosterStyle = { colors: PosterColors; effect: PosterEffect; angle: number; size: number };

/** 화면에 한 번 그려 두는 SVG 필터의 id(`KanjiTypefaceViewer`의 PosterFilters). */
export const BALLOON_FILTER_ID = "kanji-poster-balloon";

/** 0(검정)~1(흰색) 상대 휘도 */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** h 0~360, s·l 0~100 → #rrggbb */
function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** 두 색이 얼마나 달라 보이는지(대략). 0~765 */
export function colorDistance(a: string, b: string): number {
  const d = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16));
  const mean = (parseInt(a.slice(1, 3), 16) + parseInt(b.slice(1, 3), 16)) / 2;
  return Math.sqrt((2 + mean / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - mean) / 256) * d[2] ** 2);
}

/** 대비가 모자란 조합을 몇 번이고 버린 끝에도 못 만들었을 때(실제로는 거의 없다). */
const FALLBACK_COLORS: PosterColors = { bg: "#0a0a0a", ink: "#ff2a12", pop: "#ffd60a" };

/**
 * 색상(hue)을 뽑는 자리. 0~360에서 고르게 뽑으면 HSL의 절반 가까이가 초록·청록이라 형광 초록 카드만 줄줄이 나온다
 * (실제로 그랬다). 빨강·주황·노랑·파랑·보라·분홍에 자리를 더 주고, 뽑은 뒤 조금 흔든다.
 */
const HUE_ANCHORS = [0, 8, 18, 28, 40, 48, 54, 72, 100, 145, 165, 190, 205, 220, 232, 245, 262, 278, 295, 318, 332, 345];

/**
 * 색 셋을 즉석에서 만든다. 예전엔 손으로 고른 10벌에서 뽑아서 몇 번 보면 반복돼 보였다(사용자 보고).
 * 바탕은 네 가지 분위기 중 하나로 잡는다 — 채도·밝기까지 완전히 무작위면 탁한 색만 나온다.
 * 읽히는지는 만든 뒤에 잰다: 글자 3.5:1, 포인트 3:1. 글자와 포인트도 확실히 달라야 줄무늬·스티커가 보인다.
 */
export function makeColors(random: () => number = Math.random): PosterColors {
  const between = (min: number, max: number) => min + random() * (max - min);
  const pickHue = () => HUE_ANCHORS[Math.floor(random() * HUE_ANCHORS.length)] + between(-6, 6);
  // 초록~청록은 같은 밝기라도 형광으로 보여서 채도를 낮춘다.
  const vivid = (h: number, l: number) => hsl(h, h > 62 && h < 200 ? between(55, 80) : between(82, 100), l);
  // 밝은 쪽(크림·파스텔·원색)과 어두운 쪽을 반반 — 대비가 모자란 쪽은 아래에서 걸러진다.
  const color = () => {
    const h = pickHue();
    return random() < 0.55 ? vivid(h, between(52, 90)) : vivid(h, between(14, 48));
  };
  for (let tries = 0; tries < 300; tries++) {
    const h = pickHue();
    const mood = random();
    const bg =
      mood < 0.5
        ? vivid(h, between(42, 56)) // 원색
        : mood < 0.7
          ? hsl(h, between(60, 95), between(78, 88)) // 파스텔
          : mood < 0.88
            ? hsl(h, between(55, 85), between(13, 24)) // 짙은 색
            : hsl(h, between(10, 45), random() < 0.5 ? between(3, 7) : between(91, 95)); // 검정·크림
    // 같은 바탕에서 글자색을 몇 번 더 찾아본다 — 바로 버리면 짝을 찾기 쉬운 노랑·연두 바탕만 살아남는다.
    for (let n = 0; n < 30; n++) {
      const ink = color();
      const pop = color();
      if (
        contrast(bg, ink) >= 3.5 &&
        contrast(bg, pop) >= 3 &&
        contrast(ink, pop) >= 1.5 &&
        colorDistance(ink, pop) >= 200
      ) {
        return { bg, ink, pop };
      }
    }
  }
  return FALLBACK_COLORS;
}

/** 이미 떠 있는 바탕색들과 확실히 달라 보이는 색. 끝내 없으면 가장 먼 것. */
const DISTINCT_BG = 130;
function makeDistinctColors(others: string[], random: () => number): PosterColors {
  let best = makeColors(random);
  let bestGap = -1;
  for (let tries = 0; tries < 40; tries++) {
    const next = makeColors(random);
    const gap = Math.min(Infinity, ...others.map((bg) => colorDistance(bg, next.bg)));
    if (gap >= DISTINCT_BG) return next;
    if (gap > bestGap) [best, bestGap] = [next, gap];
  }
  return best;
}

/** 빛 번짐은 어두운 배경에서만 보이고, 이미 입체·테두리로 그려진 서체(`busy`)에 테두리를 더하면 획이 뭉친다. */
export function canUse(effect: PosterEffect, colors: PosterColors, face: PosterFace): boolean {
  if (face.busy) return effect === "plain" || effect === "gradient";
  if (effect === "outline" && face.noOutline) return false;
  if (effect === "glow") return luminance(colors.bg) < 0.12;
  return true;
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const pool = [...list];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function rollTexture(random: () => number) {
  return { angle: Math.floor(random() * 360), size: random() };
}

/** 카드마다 색과 효과를 하나씩 — 바탕색은 서로 확실히 다르고, 효과도 되도록 안 겹친다. */
export function rollStyles(faces: PosterFace[], random: () => number = Math.random): PosterStyle[] {
  const left = shuffled(POSTER_EFFECTS, random);
  const used: string[] = [];
  return faces.map((face) => {
    const colors = makeDistinctColors(used, random);
    used.push(colors.bg);
    const at = left.findIndex((e) => canUse(e, colors, face));
    return { colors, effect: at < 0 ? "plain" : left.splice(at, 1)[0], ...rollTexture(random) };
  });
}

/** 카드 하나만 다시 뽑는다 — 지금 색·다른 카드의 색과 다르게, 효과도 지금과 다르게. */
export function rerollStyle(
  styles: PosterStyle[],
  index: number,
  face: PosterFace,
  random: () => number = Math.random
): PosterStyle {
  const colors = makeDistinctColors(styles.map((s) => s.colors.bg), random);
  const effect = shuffled(POSTER_EFFECTS, random).find((e) => e !== styles[index].effect && canUse(e, colors, face));
  return { colors, effect: effect ?? "plain", ...rollTexture(random) };
}

/** 글자 안쪽을 무늬로 채운다. */
function filled(image: string, size?: string): CSSProperties {
  return {
    color: "transparent",
    backgroundImage: image,
    backgroundSize: size,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
  };
}

/** 옆면 — 짧은 간격으로 그림자를 겹쳐 이어진 면처럼 보이게 한다. */
function extrudeShadow(color: string, angle: number, depth: number): string {
  const steps = 14;
  const rad = (angle * Math.PI) / 180;
  return Array.from({ length: steps }, (_, i) => {
    const d = (depth * (i + 1)) / steps;
    return `${(Math.cos(rad) * d).toFixed(4)}em ${(Math.sin(rad) * d).toFixed(4)}em 0 ${color}`;
  }).join(", ");
}

/**
 * 효과의 CSS. 길이는 전부 em — 글자 크기가 화면마다 크게 달라서다.
 * 테두리는 `paint-order: stroke`로 글자 **뒤에** 긋는다. 앞에 그으면 획이 가늘어지고, 조각이 겹친 글꼴(Noto)은
 * 획이 만나는 자리마다 안쪽 선이 드러난다.
 */
export function posterTextStyle({ colors: { bg, ink, pop }, effect, angle, size }: PosterStyle): CSSProperties {
  const em = (min: number, max: number) => `${(min + size * (max - min)).toFixed(4)}em`;
  switch (effect) {
    case "plain":
      return { color: ink };
    case "outline":
      return { color: bg, WebkitTextStroke: `${em(0.03, 0.055)} ${ink}`, paintOrder: "stroke fill" };
    case "sticker":
      return {
        color: ink,
        WebkitTextStroke: `${em(0.045, 0.08)} ${pop}`,
        paintOrder: "stroke fill",
        strokeLinejoin: "round",
      };
    case "extrude":
      return {
        color: ink,
        textShadow: extrudeShadow(pop, angle, 0.045 + size * 0.05),
      };
    case "gradient":
      return filled(`linear-gradient(${angle}deg, ${ink} 25%, ${pop} 80%)`);
    case "stripes":
      return filled(`repeating-linear-gradient(${angle}deg, ${ink} 0 ${em(0.025, 0.05)}, ${pop} ${em(0.025, 0.05)} ${em(0.04, 0.085)})`);
    case "dots":
      return filled(
        `radial-gradient(circle, ${pop} 0 32%, transparent 36%), linear-gradient(${ink}, ${ink})`,
        `${em(0.035, 0.075)} ${em(0.035, 0.075)}, auto`
      );
    case "glow":
      return { color: ink, textShadow: `0 0 0.03em ${pop}, 0 0 0.1em ${pop}, 0 0 0.24em ${ink}` };
    case "balloon":
      return { color: ink, filter: `url(#${BALLOON_FILTER_ID})` };
  }
}
