import type { ReactNode } from "react";
import type { GardenStage, PlantLook } from "../lib/wordGarden";

const STEM = "#4c9a3c";
const SOIL = "#8a5a3b";
const SOIL_DARK = "#6f452b";
const CENTER = "#ffc83d";
const CENTER_DARK = "#7a4a21";

/** 한 점을 중심으로 둥글게 놓은 꽃잎. */
function petals(n: number, draw: (key: number) => ReactNode) {
  return Array.from({ length: n }, (_, i) => (
    <g key={i} transform={`rotate(${(360 / n) * i})`}>
      {draw(i)}
    </g>
  ));
}

/** 꽃 머리 — (0,0)이 줄기 끝. */
function FlowerHead({ look }: { look: PlantLook }) {
  const { kind, petal } = look;
  switch (kind) {
    case "daisy":
      return (
        <>
          {petals(9, () => <ellipse cx="0" cy="-8.5" rx="3.1" ry="6.2" fill={petal} />)}
          <circle r="4.6" fill={petal === "#ffd23f" ? CENTER_DARK : CENTER} />
        </>
      );
    case "blossom":
      return (
        <>
          {petals(5, () => <circle cx="0" cy="-7" r="6.2" fill={petal} />)}
          {petals(5, () => <circle cx="0" cy="-4.6" r="0.9" fill={CENTER_DARK} opacity="0.55" />)}
          <circle r="2.8" fill={petal === "#ffd23f" ? CENTER_DARK : CENTER} />
        </>
      );
    case "sunflower":
      return (
        <>
          {petals(14, () => <path d="M-2.6 -6 Q0 -17 2.6 -6Z" fill={petal} />)}
          <circle r="7" fill={CENTER_DARK} />
          <circle r="4" fill="#5b3415" />
        </>
      );
    case "tulip":
      return (
        <>
          <path d="M-9 -13 Q-5 -9 -3.5 -12 Q0 -18 3.5 -12 Q5 -9 9 -13 Q11 3 0 4 Q-11 3 -9 -13Z" fill={petal} />
          <path d="M0 -15 Q-5 -6 0 3 Q5 -6 0 -15Z" fill="#000" opacity="0.1" />
        </>
      );
    case "bell":
      return (
        <>
          <path d="M0 4 Q0 -10 -11 -9 M0 -1 Q2 -9 11 -6" fill="none" stroke={STEM} strokeWidth="2" strokeLinecap="round" />
          {[
            [-11, -9],
            [11, -6],
            [0, -11],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M-5.5 9 Q-5 -1 0 -1 Q5 -1 5.5 9 Q3 7 0 9.5 Q-3 7 -5.5 9Z" fill={petal} />
              <circle cy="9.6" r="1.5" fill={CENTER} />
            </g>
          ))}
        </>
      );
  }
}

function Leaf({ x, y, size, right, color }: { x: number; y: number; size: number; right?: boolean; color: string }) {
  return (
    <path
      d="M0 0 Q4 -9 13 -8 Q11 1 0 0Z"
      fill={color}
      transform={`translate(${x} ${y}) scale(${right ? size : -size} ${size})`}
    />
  );
}

/** 단어 하나의 식물. 땅은 y=66, 그림은 전부 여기서 그린다(그림 파일 없음). */
function GardenPlant({ stage, look, className = "" }: { stage: GardenStage; look: PlantLook; className?: string }) {
  const { petal, leaf } = look;
  return (
    <svg viewBox="0 0 64 74" className={className} aria-hidden>
      <ellipse cx="32" cy="67" rx={stage === "tree" ? 19 : 15} ry="5" fill={SOIL} />
      <ellipse cx="32" cy="66" rx="9" ry="2.4" fill={SOIL_DARK} opacity="0.55" />
      {stage === "seed" && (
        <g transform="translate(32 61) rotate(18)">
          <ellipse rx="4.4" ry="6" fill="#d9a066" />
          <path d="M-1.5 -4 Q-3 0 -1 3" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />
        </g>
      )}
      {/* 뿌리를 축으로 살랑살랑 — transform-origin이 땅이라 뽑혀 보이지 않는다. */}
      <g className="garden-sway" style={{ transformOrigin: "32px 66px", animationDelay: `${look.delay}s` }}>
        <g transform={`translate(32 66) scale(${look.flip ? -look.scale : look.scale} ${look.scale})`}>
          {stage === "sprout" && (
            <>
              <path d="M0 0 V-11" stroke={STEM} strokeWidth="2.6" strokeLinecap="round" />
              <Leaf x={0} y={-10} size={0.8} color={leaf} />
              <Leaf x={0} y={-10} size={0.8} right color={leaf} />
            </>
          )}
          {stage === "leaf" && (
            <>
              <path d="M0 0 Q2 -12 0 -26" fill="none" stroke={STEM} strokeWidth="2.8" strokeLinecap="round" />
              <Leaf x={0.8} y={-9} size={1.05} color={leaf} />
              <Leaf x={0.8} y={-14} size={1.05} right color={leaf} />
              <Leaf x={0} y={-25} size={0.8} color={leaf} />
              <Leaf x={0} y={-25} size={0.8} right color={leaf} />
            </>
          )}
          {stage === "bud" && (
            <>
              <path d="M0 0 Q3 -16 0 -34" fill="none" stroke={STEM} strokeWidth="2.8" strokeLinecap="round" />
              <Leaf x={1} y={-10} size={1.15} color={leaf} />
              <Leaf x={1.2} y={-17} size={1.1} right color={leaf} />
              <path d="M0 -49 Q8 -40 0 -33 Q-8 -40 0 -49Z" fill={petal} />
              <path d="M-5.4 -39 Q-3 -37 0 -41 Q3 -37 5.4 -39 Q5 -32 0 -32 Q-5 -32 -5.4 -39Z" fill={leaf} />
            </>
          )}
          {stage === "flower" && (
            <>
              <path d="M0 0 Q3 -18 0 -40" fill="none" stroke={STEM} strokeWidth="3" strokeLinecap="round" />
              <Leaf x={1} y={-9} size={1.25} color={leaf} />
              <Leaf x={1.4} y={-17} size={1.2} right color={leaf} />
              <g transform="translate(0 -42)">
                <FlowerHead look={look} />
              </g>
            </>
          )}
          {stage === "tree" && (
            <>
              <path d="M-4 1 Q-2 -14 -3 -26 H3 Q2 -14 5 1Z" fill="#9a6a45" />
              <circle cx="-12" cy="-30" r="11" fill={leaf} />
              <circle cx="12" cy="-30" r="11" fill={leaf} />
              <circle cx="0" cy="-42" r="15" fill={leaf} />
              <circle cx="-5" cy="-47" r="7" fill="#fff" opacity="0.14" />
              {[
                [-14, -32],
                [-6, -42],
                [5, -51],
                [8, -36],
                [16, -28],
                [-3, -28],
              ].map(([x, y]) => (
                <g key={`${x}`} transform={`translate(${x} ${y})`}>
                  {petals(5, () => <circle cy="-2" r="1.9" fill={petal} />)}
                  <circle r="1.2" fill={CENTER} />
                </g>
              ))}
            </>
          )}
        </g>
      </g>
    </svg>
  );
}

export default GardenPlant;
