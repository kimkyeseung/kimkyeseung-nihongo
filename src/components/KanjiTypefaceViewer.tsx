import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import LoadingMascot from "./LoadingMascot";
import { useScrollLock } from "../hooks/useScrollLock";
import { useKanjiView } from "../stores/pageStateStore";
import { loadKanjiTypefaces, typefacesFor, type LoadedTypefaces } from "../lib/kanjiTypefaces";
import { BALLOON_FILTER_ID, posterTextStyle, rerollStyle, rollStyles } from "../lib/kanjiPoster";

/**
 * 한 한자를 여러 서체로 넘겨 보는 팝업. 여는 쪽(`KanjiDetail`)이 방문 기록에 실어 뒤로가기로 닫힌다.
 *
 * 넘김은 framer 드래그가 아니라 **가로 스크롤 스냅**이다 — 손가락을 그대로 따라오고 세로 제스처와 안 싸운다.
 * 포털이어도 React 이벤트는 부모(한자 상세)로 올라가므로 `data-no-swipe`가 없으면 서체를 넘길 때 뒤의 한자까지 넘어간다.
 */
function KanjiTypefaceViewer({ kanji, onClose }: { kanji: string; onClose: () => void }) {
  useScrollLock(true);
  // 깜짝 서체·색·효과는 열 때 한 번 뽑는다. 열려 있는 동안은 글자를 누른 카드만 다시 뽑는다.
  const [faces] = useState(() => typefacesFor(kanji));
  const [rolled, setStyles] = useState(() => rollStyles(faces));
  const effectsOn = useKanjiView((s) => s.typefaceEffects);
  const toggleEffects = useKanjiView((s) => s.toggleTypefaceEffects);
  // 뽑아 둔 효과는 지우지 않고 그릴 때만 뺀다 — 다시 켜면 보던 모습 그대로 돌아온다.
  const styles = effectsOn ? rolled : rolled.map((s) => ({ ...s, effect: "plain" as const }));
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<LoadedTypefaces | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    loadKanjiTypefaces(kanji, faces).then(
      (result) => alive && setLoaded(result),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, [kanji, faces, attempt]);

  function retry() {
    setFailed(false);
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  function reroll(i: number) {
    setStyles((prev) => prev.map((s, j) => (j === i ? rerollStyle(prev, i, faces[i]) : s)));
  }

  function goTo(next: number) {
    const track = trackRef.current;
    if (!track || next < 0 || next >= faces.length) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
  }

  // 키는 capture에서 먼저 받아 멈춘다 — 안 그러면 뒤의 한자 상세가 같은 ←/→로 옆 글자로 넘어간다.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goTo(index - 1);
      else if (e.key === "ArrowRight") goTo(index + 1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", onKey, true);
    closeRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const { bg, ink } = styles[index].colors;
  // 떠 있는 버튼은 글자색 바탕에 배경색 글씨 — 두 카드 사이를 넘기는 중에도 읽힌다.
  const floating = { backgroundColor: ink, color: bg };
  const floatingClass =
    "absolute z-10 flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none transition-colors duration-200 disabled:opacity-0";

  return createPortal(
    <div
      data-modal
      data-no-swipe
      role="dialog"
      aria-modal="true"
      aria-label={`${kanji} 서체 보기`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 sm:p-6"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      {/* 휴대폰은 화면 전체, 넓은 화면은 큰 포스터 한 장. */}
      <div
        className="relative h-full w-full overflow-hidden transition-colors duration-200 sm:max-w-3xl sm:rounded-3xl"
        style={{ backgroundColor: bg, color: ink }}
        onClick={(e) => e.stopPropagation()}
      >
        <PosterFilters />
        <button
          ref={closeRef}
          onClick={onClose}
          className={`${floatingClass} right-4 top-[calc(1rem+env(safe-area-inset-top))]`}
          style={floating}
          aria-label="닫기"
        >
          ×
        </button>
        {!failed && (
          <button
            onClick={toggleEffects}
            className="absolute right-[4.5rem] top-[calc(1rem+env(safe-area-inset-top))] z-10 h-11 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors duration-200"
            style={floating}
          >
            {effectsOn ? "효과 끄기" : "효과 켜기"}
          </button>
        )}

        {failed ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-lg">
            <p>서체를 받지 못했어요. 인터넷 연결을 확인해 주세요.</p>
            <button onClick={retry} className="rounded-2xl px-6 py-3 font-bold" style={floating}>
              다시 받기
            </button>
          </div>
        ) : (
          <>
            <div
              ref={trackRef}
              className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              onScroll={(e) => {
                const el = e.currentTarget;
                setIndex(Math.max(0, Math.min(faces.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
              }}
            >
              {faces.map((t, i) => (
                <div
                  key={t.id}
                  className="relative flex h-full w-full shrink-0 snap-center snap-always flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[calc(4rem+env(safe-area-inset-top))]"
                  style={{ backgroundColor: styles[i].colors.bg, color: styles[i].colors.ink }}
                >
                  <p className="absolute left-5 top-[calc(1rem+env(safe-area-inset-top))] flex h-11 w-[calc(100%-12.5rem)] items-center break-keep text-sm leading-tight">
                    글자를 누르면 {effectsOn ? "스타일이" : "색이"} 바뀌어요
                  </p>
                  {/* 글자는 남은 칸을 꽉 채운다 — 칸 크기 기준(cq)이라 가로·세로 어느 쪽이 좁아도 안 잘린다. */}
                  <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
                    {!loaded ? (
                      <LoadingMascot />
                    ) : loaded[t.id] ? (
                      <button
                        onClick={() => reroll(i)}
                        aria-label={`${t.label} 카드 스타일 바꾸기`}
                        className="select-none leading-none"
                        style={{ fontSize: "min(88cqw, 90cqh)" }}
                      >
                        {/* padding·margin은 무늬 채우기(background-clip)가 글자 상자 밖 획을 자르지 않게 하는 여유다. */}
                        <motion.span
                          key={styles[i].colors.bg + styles[i].effect}
                          lang="ja"
                          className="-m-[0.15em] block p-[0.15em]"
                          initial={{ scale: 0.88 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 420, damping: 16 }}
                          style={{ fontFamily: `"${loaded[t.id]}"`, ...posterTextStyle(styles[i]) }}
                        >
                          {kanji}
                        </motion.span>
                      </button>
                    ) : (
                      <button onClick={retry} className="p-4 text-lg underline">
                        이 서체는 받지 못했어요 · 다시 받기
                      </button>
                    )}
                  </div>
                  <div className="flex h-24 shrink-0 flex-col items-center justify-center px-16 text-center">
                    <p className="text-2xl font-bold">{t.label}</p>
                    <p className="text-sm">{t.seenIn}</p>
                    <p className="mt-0.5 text-xs">
                      {t.family} · {i + 1} / {faces.length}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <button
              className={`${floatingClass} bottom-[calc(7.1rem+env(safe-area-inset-bottom))] left-4`}
              style={floating}
              disabled={index === 0}
              onClick={() => goTo(index - 1)}
              aria-label="이전 서체"
            >
              ‹
            </button>
            <button
              className={`${floatingClass} bottom-[calc(7.1rem+env(safe-area-inset-bottom))] right-4`}
              style={floating}
              disabled={index === faces.length - 1}
              onClick={() => goTo(index + 1)}
              aria-label="다음 서체"
            >
              ›
            </button>

            {/* 한눈에 비교 — 넘기기만 있으면 앞 서체를 기억해서 견줘야 한다. 그래서 스크롤 없이 다 보이게 n등분한다. */}
            <div
              className="absolute inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${faces.length}, minmax(0, 1fr))` }}
            >
              {faces.map((t, i) => (
                <button
                  key={t.id}
                  onClick={() => goTo(i)}
                  aria-label={`${t.label}로 보기`}
                  aria-current={i === index}
                  className="flex h-14 items-center justify-center rounded-xl text-[2rem] leading-none"
                  style={{
                    backgroundColor: styles[i].colors.bg,
                    color: styles[i].colors.ink,
                    fontFamily: loaded?.[t.id] ? `"${loaded[t.id]}"` : undefined,
                    // 고른 칸은 배경과 색이 같아서 두꺼운 테두리로, 나머지는 얇은 테두리로 가른다.
                    boxShadow: `inset 0 0 0 ${i === index ? 4 : 1}px ${i === index ? ink : styles[i].colors.ink}`,
                  }}
                >
                  <span lang="ja">{loaded?.[t.id] ? kanji : <span className="text-base">…</span>}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

/** 풍선(볼록한 광택) 효과가 쓰는 SVG 필터. CSS로는 못 만든다. */
function PosterFilters() {
  return (
    <svg className="absolute h-0 w-0" aria-hidden>
      <filter id={BALLOON_FILTER_ID} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="bump" />
        <feSpecularLighting in="bump" surfaceScale="7" specularConstant="0.95" specularExponent="22" lightingColor="#fff" result="shine">
          <feDistantLight azimuth="235" elevation="48" />
        </feSpecularLighting>
        <feComposite in="shine" in2="SourceAlpha" operator="in" result="shineIn" />
        <feDiffuseLighting in="bump" surfaceScale="6" diffuseConstant="1.25" lightingColor="#fff" result="shade">
          <feDistantLight azimuth="235" elevation="55" />
        </feDiffuseLighting>
        <feBlend in="SourceGraphic" in2="shade" mode="multiply" result="lit" />
        <feComposite in="lit" in2="SourceAlpha" operator="in" result="body" />
        <feMerge>
          <feMergeNode in="body" />
          <feMergeNode in="shineIn" />
        </feMerge>
      </filter>
    </svg>
  );
}

export default KanjiTypefaceViewer;
