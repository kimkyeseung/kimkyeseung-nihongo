import { Fragment, useCallback, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import ClickableSentence from "../components/ClickableSentence";
import GemmaEngineNotice from "../components/GemmaEngineNotice";
import LoadingMascot from "../components/LoadingMascot";
import PromptApiTroubleshootDialog from "../components/PromptApiTroubleshootDialog";
import PromptApiUnsupportedNotice from "../components/PromptApiUnsupportedNotice";
import SentenceActions from "../components/SentenceActions";
import SentenceGrammar from "../components/SentenceGrammar";
import SpeakButton from "../components/SpeakButton";
import { useAiModel } from "../hooks/useAiModel";
import { usePromptApiTroubleshoot } from "../hooks/usePromptApiTroubleshoot";
import { useSentenceDialogs } from "../hooks/useSentenceDialogs";
import type { WordEntry } from "../types/dictionary";
import { findWordById, levelLabel } from "../lib/dictionary";
import KanjiChips from "../components/KanjiChips";
import { backLabel, originFromState } from "../lib/wordLink";
import { getKoreanReadingForWord } from "../lib/kanji";
import { kanaHeadwordReason, nonJoyoKanji } from "../lib/headword";
import { isAppKanji } from "../lib/headwordDisplay";
import {
  buildExamplePrompt,
  buildRewritePrompt,
  parseExampleResponse,
  type ExampleDifficulty,
  type ParsedExample,
  type WordExample,
} from "../lib/wordExamples";
import { VERB_FORM_LABEL, detectAdjectiveType, getVerbConjugations } from "../lib/verbConjugation";
import { translatePos } from "../lib/posTags";
import { useWordbookStore } from "../stores/wordbookStore";
import { useGamificationStore } from "../stores/gamificationStore";
import { recordStudyEvent } from "../stores/learnerMemoryStore";
import { useWordExamples } from "../stores/pageStateStore";
import { XP_REWARDS } from "../lib/xpRewards";

// zustand 셀렉터가 매번 새 배열을 만들면 스냅샷이 계속 달라지므로 빈 목록은 하나를 돌려쓴다.
const NO_EXAMPLES: WordExample[] = [];

/** 지금 무엇을 만들고 있는지 — 스트리밍 미리보기를 어느 자리에 끼워 넣을지도 이걸로 정한다. */
type PendingJob =
  | { kind: "sense"; senseIndex: number }
  | { kind: "variant"; senseIndex: number; sourceId: string };

/**
 * 뜻 목록과, **그 뜻으로 만든 예문**을 함께 그린다.
 *
 * 왜 뜻 목록과 한 컴포넌트인가: 예문 생성 버튼이 뜻마다 붙기 때문이다. 표제어 하나에 뜻이 여러
 * 개인 경우가 흔한데 예전에는 페이지 맨 아래에 버튼이 하나뿐이라, 모델이 그중 아무 뜻이나 집어
 * 방금 읽은 뜻과 상관없는 예문을 내놓곤 했다.
 *
 * 예문은 생성형 작업이라 LLM을 쓰지만, 후리가나는 `ClickableSentence`가 사전 데이터에서만
 * 가져와 오버레이한다(LLM이 읽기를 지어내지 않도록).
 */
function WordSenses({ entry }: { entry: WordEntry }) {
  // **useLanguageModel을 직접 부르면 안 된다 (실제로 겪은 버그).** 그러면 Chrome 내장 AI만
  // 보게 되어, Gemma를 받아 쓰는 브라우저에서 대문에는 ✅가 떠 있는데 이 화면만
  // "내장 AI를 쓸 수 없어요"가 뜬다. 엔진을 갈아끼우는 창구는 useAiModel 하나뿐이다.
  const model = useAiModel("");
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const { troubleshootError, reportError, dismissTroubleshoot } = usePromptApiTroubleshoot();
  // 생성해둔 예문은 단어별로 store에 남겨, 다른 탭에 갔다 와도 다시 만들지 않아도 되게 한다.
  const examples = useWordExamples((s) => s.byWordId[entry.id] ?? NO_EXAMPLES);
  const addExamples = useWordExamples((s) => s.addExamples);
  const insertVariant = useWordExamples((s) => s.insertVariant);
  const [job, setJob] = useState<PendingJob | null>(null);
  const [streamingRaw, setStreamingRaw] = useState("");
  const { handlers: sentenceHandlers, dialogs: sentenceDialogs } = useSentenceDialogs(`word:${entry.id}`);

  const isLoading = job !== null;
  const preview = useMemo(
    () => (streamingRaw ? parseExampleResponse(streamingRaw) : []),
    [streamingRaw]
  );

  /** 프롬프트를 흘려받아 미리보기로 보여주고, 끝나면 `commit`에 넘긴다(두 버튼이 공유). */
  const run = useCallback(
    async (next: PendingJob, prompt: string, commit: (parsed: ParsedExample[]) => void) => {
      if (isLoading) return;
      setJob(next);
      setStreamingRaw("");
      try {
        let acc = "";
        for await (const chunk of model.promptStreaming(prompt)) {
          acc += chunk;
          setStreamingRaw(acc);
        }
        const parsed = parseExampleResponse(acc);
        if (parsed.length === 0) return;
        // **XP는 성공한 생성에만, 그리고 그 단어의 첫 예문에만 준다.** 예전에는 버튼을 누르는
        // 순간 무조건 지급해서 연타로 무한히 쌓였고, 생성이 실패해도 들어갔다 — 오십음도에서
        // 고쳤던 것과 같은 문제이고, "안 된 상태 → 된 상태로 바뀔 때만"이라는 게이미피케이션
        // 규칙 그대로다. 목록은 메모리에만 있으므로 새로고침하면 한 번 더 받을 수 있는데,
        // 그때마다 모델을 실제로 돌려야 해서 연타처럼 긁을 수 있는 구멍은 아니다.
        const first = (useWordExamples.getState().byWordId[entry.id]?.length ?? 0) === 0;
        commit(parsed);
        if (first) recordProgress(XP_REWARDS.exampleGenerated);
      } catch (err) {
        reportError(err);
      } finally {
        setJob(null);
        setStreamingRaw("");
      }
    },
    [entry.id, isLoading, model, recordProgress, reportError]
  );

  const generateForSense = useCallback(
    (senseIndex: number) => {
      if (!entry.senses[senseIndex]) return;
      void run({ kind: "sense", senseIndex }, buildExamplePrompt(entry, senseIndex), (parsed) =>
        addExamples(
          entry.id,
          parsed.map((p) => ({ ...p, id: crypto.randomUUID(), senseIndex }))
        )
      );
    },
    [addExamples, entry, run]
  );

  const rewrite = useCallback(
    (source: WordExample, direction: ExampleDifficulty) => {
      void run(
        { kind: "variant", senseIndex: source.senseIndex, sourceId: source.id },
        buildRewritePrompt(entry, source, direction),
        ([first]) => {
          if (!first) return;
          insertVariant(entry.id, source.id, {
            ...first,
            id: crypto.randomUUID(),
            senseIndex: source.senseIndex,
            variantOf: direction,
          });
        }
      );
    },
    [entry, insertVariant, run]
  );

  // 안내 화면은 **예문 버튼 자리만** 대신한다 — 예전처럼 컴포넌트 전체를 대신하면 AI를 못 쓰는
  // 브라우저에서 뜻풀이까지 통째로 사라진다. 뜻은 사전 데이터라 AI와 아무 상관이 없다.
  // ("unavailable"은 API 객체는 있는데 모델을 못 쓰는 상태다 — Whale 등 크로미움 포크, 플래그
  //  꺼짐. 빼먹으면 화면은 멀쩡한데 누르는 순간 실패한다.)
  const aiNotice =
    model.engine === "gemma4" &&
    (model.status === "model-missing" || model.status === "unsupported") ? (
      // Gemma를 골랐는데 못 쓰는 경우는 원인(모델 없음/WebGPU 없음)도 해결법도 달라 화면이 다르다.
      <GemmaEngineNotice reason={model.status} feature="예문 생성" />
    ) : model.status === "unsupported" || model.status === "unavailable" ? (
      <PromptApiUnsupportedNotice feature="LLM 예문 생성" />
    ) : null;
  const canGenerate = model.status !== "checking" && aiNotice === null;

  /** 아직 완성되지 않은 문장이라 단어 탭·후리가나 없이 글자만 보여준다(반 토막 단어는 눌러도 의미가 없다). */
  const previewCards =
    preview.length === 0 ? (
      <LoadingMascot label="예문 만드는 중..." />
    ) : (
      <ul className="flex flex-col gap-3">
        {preview.map((ex, i) => (
          <li key={i} className="rounded-2xl bg-gray-50 p-3 opacity-60">
            <p className="font-ja text-lg">{ex.japanese}</p>
            {ex.korean && <p className="mt-1 text-sm text-gray-500">{ex.korean}</p>}
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <ol className="mt-5 flex flex-col gap-6">
        {entry.senses.map((sense, senseIndex) => {
          const senseExamples = examples.filter((ex) => ex.senseIndex === senseIndex);
          return (
            <li key={senseIndex}>
              <div className="flex flex-wrap gap-1">
                {sense.pos.map((p) => (
                  <span
                    key={p}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500"
                  >
                    {translatePos(p)}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-gray-700">
                {senseIndex + 1}. {sense.glosses.join("; ")}
              </p>

              {senseExamples.length > 0 && (
                <ul className="mt-3 flex flex-col gap-3">
                  {senseExamples.map((ex) => (
                    <Fragment key={ex.id}>
                      <li
                        className={`rounded-2xl bg-gray-50 p-3 ${
                          // 바꿔 만든 문장은 원문 바로 아래 한 단 들여 붙는다 — 어느 문장을
                          // 바꾼 것인지 눈으로 이어져야 비교가 된다.
                          ex.variantOf ? "ml-3 border-l-4 border-primary/20" : ""
                        }`}
                      >
                        {ex.variantOf && (
                          <p className="mb-1 text-xs text-gray-400">
                            {ex.variantOf === "easier"
                              ? "더 쉽게 바꾼 문장"
                              : "더 어렵게 바꾼 문장"}
                          </p>
                        )}
                        {/* 문장은 카드 폭을 **전부** 쓴다. 예전엔 난이도 버튼이 오른쪽에 세로로 붙어
                            있어 375px에서 한 줄이 서너 글자씩 접혔다(사용자 보고). */}
                        <p className="font-ja text-lg">
                          <ClickableSentence
                            text={ex.japanese}
                            {...sentenceHandlers}
                            excludeWord={entry.word}
                          />
                          <SentenceActions text={ex.japanese} subject="예문" translation={ex.korean} />
                        </p>
                        {ex.korean && <p className="mt-1 text-sm text-gray-500">{ex.korean}</p>}
                        {/* 사전에 없는 것(문형)은 커리큘럼이 들고 있다 — 걸리는 게 없으면 안 그린다. */}
                        <SentenceGrammar text={ex.japanese} />

                        {/* 난이도 버튼은 카드 **맨 아래 한 줄**이다 — 읽은 다음에 하는 일이라 읽는 순서의
                            끝에 두고, 문장보다 눈에 덜 띄게 흰 칩으로 둔다(원색 버튼은 "예문 더 만들기"
                            하나만). 예문마다 붙는 이유: 목록 전체에 하나만 두면 아무 상관 없는 새 문장이
                            쌓일 뿐이라, 같은 내용이 어떻게 복잡해지는지를 볼 수 없다. */}
                        {canGenerate && (
                          <div className="mt-3 flex items-center gap-2 border-t-2 border-gray-100 pt-2">
                            <span className="mr-auto text-xs text-gray-400">이 문장을</span>
                            <button
                              onClick={() => rewrite(ex, "easier")}
                              disabled={isLoading}
                              className="whitespace-nowrap rounded-full border-2 border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 hover:border-warning disabled:opacity-40"
                            >
                              <span aria-hidden className="text-warning">▼</span> 더 쉽게
                            </button>
                            <button
                              onClick={() => rewrite(ex, "harder")}
                              disabled={isLoading}
                              className="whitespace-nowrap rounded-full border-2 border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 hover:border-info disabled:opacity-40"
                            >
                              <span aria-hidden className="text-info">▲</span> 더 어렵게
                            </button>
                          </div>
                        )}
                      </li>

                      {job?.kind === "variant" && job.sourceId === ex.id && (
                        <li className="ml-3">{previewCards}</li>
                      )}
                    </Fragment>
                  ))}
                </ul>
              )}

              {job?.kind === "sense" && job.senseIndex === senseIndex && (
                <div className="mt-3">{previewCards}</div>
              )}

              {canGenerate && (
                <button
                  onClick={() => generateForSense(senseIndex)}
                  disabled={isLoading}
                  className="btn-press mt-3 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white disabled:bg-gray-200"
                  style={{ "--btn-shadow": "var(--color-primary-dark)" } as React.CSSProperties}
                >
                  {senseExamples.length > 0
                    ? "✨ 예문 더 만들기"
                    : entry.senses.length > 1
                      ? "✨ 이 뜻으로 예문"
                      : "✨ 예문 생성"}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {aiNotice && <div className="mt-6">{aiNotice}</div>}

      {/* Gemma는 첫 사용 때 2GB를 GPU에 올린다 — 안내가 없으면 눌러도 한참 반응이 없어 보인다. */}
      {model.busyLabel && <LoadingMascot label={model.busyLabel} />}

      {model.downloadProgress !== null && (
        <div className="mt-2 text-xs text-gray-400">
          모델 다운로드 중... {Math.round(model.downloadProgress * 100)}%
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${model.downloadProgress * 100}%` }}
            />
          </div>
        </div>
      )}

      <PromptApiTroubleshootDialog error={troubleshootError} onClose={dismissTroubleshoot} />
      {sentenceDialogs}
    </>
  );
}

function WordDetailPage() {
  const { id } = useParams<{ id: string }>();
  // 돌아갈 곳은 **들어온 자리**다. 여기는 사전의 하위 화면이 아니라 단어장·회화·선생님·한자·
  // 오십음도에서도 들어오는 화면이라, 예전처럼 "← 사전으로"를 박아두면 단어장에서 온 사람을
  // 엉뚱한 데로 보낸다(lib/wordLink.ts 주석).
  const entry = id ? findWordById(id) : undefined;

  if (!entry) {
    return (
      <div className="mx-auto w-full max-w-3xl p-6">
        <BackLink />
        <p className="mt-4 text-gray-400">단어를 찾을 수 없습니다 (id: {id}).</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl p-6">
      <BackLink />
      <WordDetail entry={entry} />
    </div>
  );
}

/**
 * "← 사전으로" 같은 돌아가기. **앱 안의 링크로 들어왔으면 뒤로가기와 똑같이 한 칸 되돌린다.** 예전엔 들어온
 * 화면의 경로로 새로 이동해서(push) 검색어(`?q=`)·열려 있던 한자 시트(`?k=`)가 사라졌고, 그 뒤로 뒤로가기를
 * 누르면 방금 본 단어로 되돌아왔다. 주소를 직접 열었거나 새로고침해 출처를 모르면 출처 경로로 간다.
 */
function BackLink() {
  const location = useLocation();
  const navigate = useNavigate();
  const origin = originFromState(location.state);
  // 출처가 실려 있고(앱 안의 링크로 왔다) 되돌아갈 칸이 있을 때만. react-router가 history.state에 칸 번호를 둔다.
  const cameFromLink = location.state !== null && typeof location.state === "object" && "from" in location.state;
  const historyIndex = (window.history.state as { idx?: unknown } | null)?.idx;
  const canGoBack = cameFromLink && typeof historyIndex === "number" && historyIndex > 0;

  return (
    <Link
      to={origin.to}
      onClick={(e) => {
        if (!canGoBack) return;
        e.preventDefault();
        navigate(-1);
      }}
      className="text-info"
    >
      {backLabel(origin)}
    </Link>
  );
}

/** 상용한자인가 — 앱 한자 목록(kanji.json)이 곧 상용한자다(headword.ts). */

/**
 * 단어 상세의 내용 — 이 페이지(`/word/:id`)와 넓은 화면 사전의 오른쪽 패널이 같이 쓴다
 * (한자의 `KanjiDetail`과 같은 나눔). 두 벌로 만들지 말 것.
 */
export function WordDetail({ entry }: { entry: WordEntry }) {
  const inWordbook = useWordbookStore((s) => Boolean(s.entries[entry.id]));
  const toggleWord = useWordbookStore((s) => s.toggleWord);
  const recordProgress = useGamificationStore((s) => s.recordProgress);
  const koreanReading = getKoreanReadingForWord(entry.word);
  // 姪·下さい처럼 일본에서도 가나로 쓰는 단어는 표제어를 가나로, 한자는 "이렇게도 쓴다"로만(headword.ts).
  const kanaReason = kanaHeadwordReason(entry, isAppKanji);
  const kanaScript = /^[p{Script=Katakana}ー]+$/u.test(entry.reading) ? "가타카나" : "히라가나";
  const adjectiveType = detectAdjectiveType(entry);
  const conjugations = getVerbConjugations(entry);

  function handleToggleWordbook() {
    if (!inWordbook) {
      recordProgress(XP_REWARDS.wordAdded); // 추가할 때만 XP 지급
      // 급수를 같이 남긴다 — 어휘 수준 추정의 주된 근거다(learnerProfile.ts).
      recordStudyEvent({ type: "word-added", subject: entry.word, level: entry.jlptLevel ?? undefined });
    }
    toggleWord(entry.id);
  }

  return (
    <>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">
            {levelLabel(entry.jlptLevel)}
          </span>
          {adjectiveType && (
            <span className="rounded-full bg-accent/10 px-3 py-1 text-sm text-accent">
              {adjectiveType === "i" ? "い형용사" : "な형용사"}
            </span>
          )}
          {entry.common && <span className="text-xs text-gray-400">자주 쓰는 단어</span>}
        </div>

        <button
          onClick={handleToggleWordbook}
          aria-label={inWordbook ? "단어장에서 제거" : "단어장에 추가"}
          className={`btn-press flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold ${
            inWordbook ? "bg-gray-100 text-gray-400" : "bg-primary text-white"
          }`}
          style={
            { "--btn-shadow": inWordbook ? "rgb(0 0 0 / 0.15)" : "var(--color-primary-dark)" } as React.CSSProperties
          }
        >
          {inWordbook ? "✓" : "🗂️"} 단어장
        </button>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <h2 className="font-ja text-4xl">{kanaReason ? entry.reading : entry.word}</h2>
        {/* 한자 표기를 그대로 읽히면 음성 엔진이 다른 음으로 읽을 수 있어 사전의 가나 읽기를 넘긴다. */}
        <SpeakButton text={entry.reading || entry.word} label="단어 발음 듣기" size="md" />
      </div>
      {kanaReason ? (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-gray-500">
          <span className="text-sm text-gray-400">한자 표기</span>
          <span className="font-ja text-xl">{entry.word}</span>
          {koreanReading && <span className="text-base text-gray-400">({koreanReading})</span>}
          <span className="w-full text-xs text-gray-400">
            {kanaReason === "non-joyo"
              ? `상용한자가 아닌 글자(${nonJoyoKanji(entry.word, isAppKanji).join("")})가 들어 있어 보통 ${kanaScript}로 써요.`
              : `일본에서는 보통 ${kanaScript}로 써요.`}
          </span>
        </p>
      ) : (
        <p className="mt-1 font-ja text-xl text-gray-500">
          {entry.reading}
          {koreanReading && <span className="ml-2 text-base text-gray-400">({koreanReading})</span>}
        </p>
      )}

      {/* 가나 표제어면 후리가나 줄은 위의 「한자 표기」와 같은 말이다. */}
      {!kanaReason && entry.furigana && entry.furigana.length > 0 && (
        <p className="mt-1 font-ja text-sm text-gray-400">
          {/* 오쿠리가나 조각(行く의 く)에는 rt가 없다 — 그대로 이으면 「く(undefined)」가 찍혔다. */}
          {entry.furigana.map((f) => (f.rt ? `${f.ruby}(${f.rt})` : f.ruby)).join(" ")}
        </p>
      )}

      {/* 이 단어의 한자 — 누르면 한자 페이지와 같은 상세 시트(획순·따라 쓰기·학습 완료). */}
      <KanjiChips text={entry.word} scope={`word:${entry.id}`} className="mt-3" />

      {/* 한국어 뜻이 있으면 먼저 보여준다. 없는 단어가 절반쯤 되므로(빌드 스크립트 주석 참고)
          영어 뜻 목록은 지우지 않고 그대로 아래에 남긴다 — 지우면 정보가 줄어든다. */}
      {entry.koreanMeaning && (
        <p className="mt-4 rounded-2xl bg-primary/10 px-4 py-3 text-lg text-gray-800">
          {entry.koreanMeaning.join(", ")}
        </p>
      )}

      {/* 뜻 목록보다 위에 둔다 — 뜻마다 예문이 딸려 붙으면서 목록이 길어졌고, 그 아래에 두면
          활용표가 화면 몇 개 밖으로 밀려난다. 전부 규칙으로 계산한 값이다(verbConjugation.ts). */}
      {conjugations && (
        <div className="mt-4 rounded-2xl bg-gray-50 p-4">
          <p className="text-sm text-gray-400">활용</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-3">
            {conjugations.map((row) => (
              <div key={row.form} className="min-w-0">
                <dt className="text-xs text-gray-400">
                  {VERB_FORM_LABEL[row.form].name}
                  <span className="ml-1 text-gray-300">{VERB_FORM_LABEL[row.form].hint}</span>
                </dt>
                <dd className="font-ja text-lg break-all text-gray-700">{row.kanji}</dd>
                {row.reading && <dd className="font-ja text-xs break-all text-gray-400">{row.reading}</dd>}
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* 단어가 바뀌면 예문 생성 상태(스트리밍 중인 job)를 버린다 — 패널에서 다른 단어를 고르면
          앞 단어의 미리보기가 새 단어 밑에 붙어 있으면 안 된다. */}
      <WordSenses key={entry.id} entry={entry} />
    </>
  );
}

export default WordDetailPage;
