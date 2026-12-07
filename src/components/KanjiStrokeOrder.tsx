import { useState } from "react";
import { motion } from "framer-motion";
import { useStrokes, KANJIVG_VIEW_BOX } from "../lib/kanjivg";

const STROKE_DURATION = 0.35; // 획 하나당 애니메이션 시간(초)

function KanjiStrokeOrder({ kanji, size = 160 }: { kanji: string; size?: number }) {
  const strokes = useStrokes(kanji); // 최초 호출 시 획순 데이터를 내려받는 동안 Suspense됨
  const [playKey, setPlayKey] = useState(0);

  if (strokes.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-gray-50 font-ja text-gray-300"
        style={{ width: size, height: size, fontSize: size * 0.6 }}
      >
        {kanji}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <svg key={playKey} viewBox={KANJIVG_VIEW_BOX} width={size} height={size} className="rounded-2xl bg-gray-50">
        {/* 완성된 글자 모양을 옅게 미리 보여준다 */}
        <g className="stroke-gray-200" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {strokes.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g className="stroke-primary" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {strokes.map((d, i) => (
            <motion.path
              key={i}
              d={d}
              // 길이 0인 대시도 둥근 선 끝 때문에 점으로 그려진다. 차례가 올 때까지 숨겨 둔다.
              // **pathSpacing을 1보다 크게 둘 것 (모바일에서 실제로 보였다).** framer는 `pathLength="1"` +
              // `stroke-dasharray="길이 간격"`으로 그리는데 간격 기본값이 1이라, 막 보이기 시작한 길이 0 대시가 0과
              // **1(획의 끝)** 두 자리에 되풀이된다 — 둥근 선 끝 때문에 획이 그어지기 전에 양 끝이 반짝 찍혔다.
              // 간격을 2로 두면 되풀이되는 대시가 획 밖으로 밀려나 시작점에서만 자란다.
              initial={{ pathLength: 0, pathSpacing: 2, opacity: 0 }}
              animate={{ pathLength: 1, pathSpacing: 2, opacity: 1 }}
              transition={{
                pathLength: { delay: i * STROKE_DURATION, duration: STROKE_DURATION, ease: "easeInOut" },
                opacity: { delay: i * STROKE_DURATION, duration: 0 },
              }}
            />
          ))}
        </g>
      </svg>
      <button
        onClick={() => setPlayKey((k) => k + 1)}
        className="rounded-full bg-gray-100 px-4 py-1 text-sm text-gray-600"
      >
        ↻ 다시보기
      </button>
    </div>
  );
}

export default KanjiStrokeOrder;
