import { motion, useMotionValue, useTransform } from "framer-motion";
import { Link } from "react-router-dom";
import { useWordLink } from "../hooks/useWordLink";
import type { WordEntry } from "../types/dictionary";
import { displayMeaning, levelLabel } from "../lib/dictionary";
import { headwordDisplay } from "../lib/headwordDisplay";

const SWIPE_THRESHOLD = 100;

/** 카드가 어느 쪽으로 빠지는지. 버튼으로 넘길 때는 x가 0이라 따로 알려줘야 한다. */
export type CardExit = "left" | "right" | "remove";

const exitVariants = {
  exit: (dir: CardExit) =>
    dir === "remove"
      ? { y: 300, opacity: 0, transition: { duration: 0.2 } }
      : { x: dir === "right" ? 400 : -400, opacity: 0, transition: { duration: 0.2 } },
};

/**
 * 복습 카드. **앞면은 단어만 보여준다** — 예전엔 읽기·뜻이 처음부터 다 보여서, 떠올려 보는
 * 과정 없이 "보고 넘기기"가 됐고 "안다"는 답을 믿을 수 없었다.
 *
 * **뒤집기 전에도 스와이프할 수 있다**(사용자 요청). 예전엔 뒤집어야만 drag가 켜졌는데, 보자마자
 * 아는 단어까지 매번 탭 → 스와이프 두 번을 해야 해서 번거로웠다. 앞면은 단어만 보이므로 여기서
 * "알아요"로 넘기는 것도 떠올려 보고 답한 것이라 SRS에 그대로 반영해도 된다. 탭(뒤집기)과
 * 드래그는 framer-motion이 알아서 가른다 — 조금이라도 끌면 onTap이 불리지 않는다.
 */
function WordbookCard({
  entry,
  onSwipe,
  onReveal,
  isTop,
  revealed,
  showFurigana,
}: {
  entry: WordEntry;
  onSwipe: (direction: "left" | "right") => void;
  onReveal: () => void;
  isTop: boolean;
  revealed: boolean;
  /** 켜면 앞면부터 단어 위에 읽기를 단다 — 그때는 뜻만 떠올려 보는 카드가 된다. */
  showFurigana: boolean;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-12, 12]);
  const knowOpacity = useTransform(x, [20, 120], [0, 1]);
  const unknownOpacity = useTransform(x, [-120, -20], [1, 0]);
  const showBack = isTop && revealed;
  const wordLink = useWordLink();
  // 후리가나는 사전의 `furigana`(글자별로 나눈 읽기)로만 단다 — 가나뿐인 단어는 그 필드가 없다.
  // 오쿠리가나 조각(食べる의 べる)은 rt가 비어 있으니 그대로 둔다.
  // 가나로 쓰는 단어(姪 → めい, 下さい → ください)는 앞면부터 가나다 — 후리가나를 달 한자가 없다.
  const hw = headwordDisplay(entry);
  const ruby =
    !hw.kanaReason && showFurigana && entry.furigana && entry.furigana.length > 0 ? entry.furigana : null;

  return (
    <motion.div
      className="absolute inset-0 flex flex-col justify-between rounded-3xl border-2 border-gray-100 bg-white p-6 shadow-lg"
      style={{ x, rotate }}
      drag={isTop ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.7}
      onTap={() => {
        if (isTop && !revealed) onReveal();
      }}
      onDragEnd={(_, info) => {
        // 왼쪽도 오른쪽과 똑같이 놓는 즉시 날려 보낸다. 예전엔 "모르겠어요"를 부드럽게 한다고
        // 그 자리에서 0.35초 흔든 뒤에 치웠는데, 드래그가 끝나며 가운데로 돌아가려는 스프링과
        // 흔들림이 같은 x를 두고 싸워서 카드가 공중에서 멈칫·덜컥거렸다(왼쪽만 부자연스러웠다).
        if (info.offset.x > SWIPE_THRESHOLD) onSwipe("right");
        else if (info.offset.x < -SWIPE_THRESHOLD) onSwipe("left");
      }}
      animate={isTop ? { scale: 1, y: 0 } : { scale: 0.96, y: 10 }}
      variants={exitVariants}
      exit="exit"
    >
      <motion.span
        style={{ opacity: knowOpacity }}
        className="absolute top-6 right-6 rounded-xl border-4 border-primary px-3 py-1 text-lg font-bold text-primary"
      >
        알아요
      </motion.span>
      <motion.span
        style={{ opacity: unknownOpacity }}
        className="absolute top-6 left-6 rounded-xl border-4 border-info px-3 py-1 text-lg font-bold text-info"
      >
        모르겠어요
      </motion.span>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">
          {levelLabel(entry.jlptLevel)}
        </span>
        <h3 className="mt-4 font-ja text-5xl">
          {ruby
            ? ruby.map((f, i) =>
                f.rt ? (
                  <ruby key={i}>
                    {f.ruby}
                    <rt className="text-base text-gray-500">{f.rt}</rt>
                  </ruby>
                ) : (
                  <span key={i}>{f.ruby}</span>
                )
              )
            : hw.main}
        </h3>
        {showBack ? (
          <>
            {/* 위에 후리가나가 달려 있으면 같은 읽기를 한 줄 더 쓰지 않는다. */}
            {!ruby && hw.sub && (
              <p className="mt-2 font-ja text-xl text-gray-500">
                {hw.kanaReason && <span className="mr-1 text-sm text-gray-400">한자 표기</span>}
                {hw.sub}
              </p>
            )}
            {/* 긴 뜻풀이가 카드(h-72) 밖으로 넘치지 않게 자른다 — 전체는 "단어 상세"에서 본다. */}
            <p className="mt-3 line-clamp-3 text-gray-600">{displayMeaning(entry)}</p>
          </>
        ) : (
          <p className="mt-4 text-sm text-gray-300">
            {ruby ? "뜻을 떠올려 본 뒤 탭하세요" : "읽기와 뜻을 떠올려 본 뒤 탭하세요"}
          </p>
        )}
      </div>

      {showBack ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-gray-300">← 모르겠어요 · 알아요 →</p>
          {/* 링크에서 누른 채 끌면 카드 드래그가 시작되어, 놓을 때 이동과 스와이프가 겹친다.
              링크 위에서는 드래그를 시작하지 않는다. 돌아오면 복습 세션은 store에 그대로 있다. */}
          <Link
            {...wordLink(entry.id)}
            onPointerDown={(e) => e.stopPropagation()}
            className="shrink-0 rounded-full bg-gray-100 px-3 py-1.5 text-xs text-gray-600"
          >
            단어 상세 →
          </Link>
        </div>
      ) : (
        <p className="text-center text-xs text-gray-300">탭해서 뒤집기 · 바로 넘겨도 돼요</p>
      )}
    </motion.div>
  );
}

export default WordbookCard;
