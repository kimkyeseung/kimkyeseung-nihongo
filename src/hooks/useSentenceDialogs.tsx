import { useMemo } from "react";
import KanjiDetailSheet from "../components/KanjiDetailSheet";
import WordMeaningDialog from "../components/WordMeaningDialog";
import { findWordById } from "../lib/dictionary";
import { getKanjiEntry } from "../lib/kanji";
import { useHistoryOverlay } from "./useHistoryOverlay";
import type { WordEntry } from "../types/dictionary";
import type { KanjiEntry } from "../types/kanji";

/**
 * `ClickableSentence`에 딸려오는 **두 다이얼로그(단어 뜻 · 한자 상세)의 배선**을 한 곳에 모은다.
 *
 * 왜 하나로 모았나: 문장을 보여주는 화면마다 state 두 개와 다이얼로그 두 개를 각자 복붙하고
 * 있었다(회화 말풍선·선생님 답변의 예문 칩·단어 상세의 생성 예문·단어장의 담아둔 문장 — 네
 * 곳). **`SentenceActions`를 뽑았던 것과 똑같은 이유다** — 한 자리에만 한자 다이얼로그를 안
 * 붙여도 콘솔은 조용하고, 사용자가 눌러봐야 "여긴 왜 안 열리지"가 된다.
 *
 * 두 다이얼로그는 **방문 기록에 실린다**(`useHistoryOverlay`) — 연 채 뒤로가기를 누르면 화면이 아니라
 * 다이얼로그가 닫힌다. 한자 상세에서 비슷한 한자로 건너가면 한 칸 더 쌓여 뒤로가기가 앞 글자로 돌아온다.
 *
 * 쓰는 법:
 * ```tsx
 * const { handlers, dialogs } = useSentenceDialogs();
 * <ClickableSentence text={text} {...handlers} />
 * {dialogs}
 * ```
 * 문장이 여러 개인 화면에서도 훅은 **하나만** 쓴다 — 한 번에 하나만 열리므로 기록 칸도 하나면
 * 되고, `dialogs`는 그 화면의 맨 끝에 한 번만 그린다.
 */
export function useSentenceDialogs() {
  const wordOverlay = useHistoryOverlay("word");
  const kanjiOverlay = useHistoryOverlay("kanji");
  const word = wordOverlay.value ? (findWordById(wordOverlay.value) ?? null) : null;
  const kanji = kanjiOverlay.value ? (getKanjiEntry(kanjiOverlay.value) ?? null) : null;

  const openWord = wordOverlay.open;
  const openKanji = kanjiOverlay.open;
  // ClickableSentence에 그대로 펼쳐 넣는 값이라, 여는 함수가 바뀔 때만 새로 만든다.
  const handlers = useMemo(
    () => ({
      onWordClick: (w: WordEntry) => openWord(w.id),
      onKanjiClick: (k: KanjiEntry) => openKanji(k.kanji),
    }),
    [openWord, openKanji]
  );

  const dialogs = (
    <>
      {/* 단어 상세로 떠날 때는 닫지 않는다 — 닫기(뒤로)와 이동(push)이 겹치면 엉뚱한 데 떨어진다.
          단어 상세에서 뒤로가기로 이 다이얼로그에 돌아온다. */}
      <WordMeaningDialog word={word} onClose={wordOverlay.close} onLeave={() => {}} />
      <KanjiDetailSheet
        entry={kanji}
        onClose={kanjiOverlay.close}
        onLeave={() => {}}
        onSelectKanji={(next) => openKanji(next.kanji)}
      />
    </>
  );

  return { handlers, dialogs };
}
