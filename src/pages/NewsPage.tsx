import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ClickableSentence from "../components/ClickableSentence";
import GemmaEngineNotice from "../components/GemmaEngineNotice";
import LoadingMascot from "../components/LoadingMascot";
import MarkdownAnswer from "../components/MarkdownAnswer";
import PromptApiTroubleshootDialog from "../components/PromptApiTroubleshootDialog";
import PromptApiUnsupportedNotice from "../components/PromptApiUnsupportedNotice";
import SentenceActions from "../components/SentenceActions";
import SentenceGrammar from "../components/SentenceGrammar";
import { useAiModel } from "../hooks/useAiModel";
import { useCurriculum } from "../hooks/useCurriculumPlan";
import { usePromptApiTroubleshoot } from "../hooks/usePromptApiTroubleshoot";
import { useSentenceDialogs } from "../hooks/useSentenceDialogs";
import { dictionary } from "../lib/dictionary";
import {
  buildEasyNewsPrompt,
  EASY_NEWS_LEAK_REFERENCE,
  EASY_NEWS_SYSTEM_PROMPT,
  findInvented,
  parseEasyNews,
  type EasyNews,
} from "../lib/easyNews";
import { NEWS_SOURCE_URL, wikipediaUrl, type NewsItem } from "../lib/japanNews";
import {
  buildNewsExplainPrompt,
  NEWS_EXPLAIN_LEAK_REFERENCE,
  NEWS_EXPLAIN_SYSTEM_PROMPT,
  parseNewsExplanation,
  type NewsExplanation,
} from "../lib/newsExplain";
import { looksLikePromptLeak, looksOffRole } from "../lib/promptSafety";
import { buildTeacherGrounding } from "../lib/teacherGrounding";
import { useNewsStore } from "../stores/newsStore";

const isDictionaryWord = (word: string) => dictionary.some((e) => e.word === word);

/** 원문에 없는 말이 섞이면 한 번 더 시킨다. */
const MAX_ATTEMPTS = 2;

type JobKind = "easy" | "explain";
const FEATURE_NAME: Record<JobKind, string> = { easy: "쉬운 일본어로 바꾸기", explain: "해석·설명" };

/**
 * 요즘 일본 소식(`/news`) — 위키백과 대문의 「최근 사건」을 후리가나·단어 탭과 함께 읽는다. 원문 읽기에는 AI가 필요 없고,
 * 「해석·설명」과 「쉬운 일본어로」만 온디바이스 AI를 쓴다. AI가 쓴 글은 언제나 원문 아래에 둔다 — 원문을 대신하지 않는다.
 */
function NewsPage() {
  const feed = useNewsStore((s) => s.feed);
  const status = useNewsStore((s) => s.status);
  const load = useNewsStore((s) => s.load);
  const easyByText = useNewsStore((s) => s.easy);
  const setEasy = useNewsStore((s) => s.setEasy);
  const explainedByText = useNewsStore((s) => s.explained);
  const setExplained = useNewsStore((s) => s.setExplained);
  const model = useAiModel(EASY_NEWS_SYSTEM_PROMPT);
  const explainModel = useAiModel(NEWS_EXPLAIN_SYSTEM_PROMPT);
  const curriculum = useCurriculum();
  const { troubleshootError, reportError, dismissTroubleshoot } = usePromptApiTroubleshoot();
  const { handlers, dialogs } = useSentenceDialogs("news");
  const [job, setJob] = useState<{ kind: JobKind; text: string; preview: string } | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  /** AI를 못 쓰는 브라우저에서 버튼을 누른 소식 — 그 자리에 이유를 보여준다. */
  const [notice, setNotice] = useState<{ kind: JobKind; text: string } | null>(null);
  // 페이지를 떠나면 세션이 사라져 받던 답변이 오류로 끝난다. 그건 고장이 아니라 떠난 것이다.
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    void load();
    return () => {
      aliveRef.current = false;
    };
  }, [load]);

  const feature = FEATURE_NAME[notice?.kind ?? "easy"];
  const aiNotice =
    model.engine === "gemma4" && (model.status === "model-missing" || model.status === "unsupported") ? (
      <GemmaEngineNotice reason={model.status} feature={feature} />
    ) : model.status === "unsupported" || model.status === "unavailable" ? (
      <PromptApiUnsupportedNotice feature={feature} />
    ) : null;

  /** 지금 시작해도 되는가. AI를 못 쓰면 그 소식 자리에 이유를 펼친다(같은 버튼을 또 누르면 접는다). */
  function begin(kind: JobKind, source: string): boolean {
    if (job || model.status === "checking") return false;
    if (aiNotice) {
      setNotice(notice?.kind === kind && notice.text === source ? null : { kind, text: source });
      return false;
    }
    setFailedText(null);
    setJob({ kind, text: source, preview: "" });
    return true;
  }

  async function explain(source: string) {
    if (!begin("explain", source)) return;
    try {
      explainModel.resetSession();
      const prompt = buildNewsExplainPrompt(source, buildTeacherGrounding([source], curriculum));
      let raw = "";
      let derailed = false;
      for await (const chunk of explainModel.promptStreaming(prompt)) {
        if (!aliveRef.current) return;
        raw += chunk;
        if (looksLikePromptLeak(raw, NEWS_EXPLAIN_LEAK_REFERENCE) || looksOffRole(raw, "teacher")) {
          derailed = true;
          break;
        }
        setJob({ kind: "explain", text: source, preview: raw });
      }
      if (!aliveRef.current) return;
      explainModel.resetSession();
      const parsed = derailed ? null : parseNewsExplanation(raw, source);
      if (parsed) setExplained(source, parsed);
      else {
        console.warn("[소식] 쓸 수 없는 해석", raw);
        setFailedText(source);
      }
    } catch (err) {
      if (aliveRef.current) reportError(err);
    } finally {
      if (aliveRef.current) setJob(null);
    }
  }

  async function makeEasy(source: string) {
    if (!begin("easy", source)) return;
    let best: EasyNews | null = null;
    try {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        // 소식마다 새 세션 — 앞 소식의 이름이 다음 글에 섞이지 않게.
        model.resetSession();
        let raw = "";
        let leaked = false;
        for await (const chunk of model.promptStreaming(buildEasyNewsPrompt(source, best?.invented))) {
          if (!aliveRef.current) return;
          raw += chunk;
          if (looksLikePromptLeak(raw, EASY_NEWS_LEAK_REFERENCE)) {
            leaked = true;
            break;
          }
          setJob({ kind: "easy", text: source, preview: parseEasyNews(raw, source)?.japanese ?? "" });
        }
        if (leaked) {
          console.warn("[소식] 지시문을 옮긴 답변", raw);
          model.resetSession();
          break;
        }
        const parsed = parseEasyNews(raw, source);
        if (!parsed) {
          console.warn("[소식] 형식이 맞지 않는 답변", raw);
          continue;
        }
        const next: EasyNews = { ...parsed, invented: findInvented(source, parsed, isDictionaryWord) };
        if (!best || next.invented.length < best.invented.length) best = next;
        if (best.invented.length === 0) break;
      }
      if (best) setEasy(source, best);
      else setFailedText(source);
    } catch (err) {
      if (!aliveRef.current) return;
      // 첫 시도로 건진 글이 있으면 그것이라도 보여준다.
      if (best) setEasy(source, best);
      else reportError(err);
    } finally {
      if (aliveRef.current) setJob(null);
    }
  }

  const { busyLabel, downloadProgress } = job?.kind === "explain" ? explainModel : model;

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <h2 className="text-xl text-primary">📰 요즘 일본 소식</h2>
      <p className="mt-1 text-sm text-gray-500">
        일본어 위키백과에 실린 최근 사건이에요. 단어를 누르면 뜻이 나와요. 매일 바뀌지는 않아요.
      </p>
      {feed?.updatedAt && (
        <p className="mt-1 text-xs text-gray-400">
          위키백과에서 마지막으로 고친 날: {new Date(feed.updatedAt).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}
        </p>
      )}

      {!feed && status !== "error" && (
        <div className="mt-10 flex justify-center">
          <LoadingMascot label="소식을 받아 오는 중..." />
        </div>
      )}
      {status === "error" && (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-gray-50 p-5 text-center text-sm text-gray-600">
          <p>{feed ? "새 소식을 받지 못해 전에 받은 소식을 보여드려요." : "소식을 받지 못했어요. 인터넷 연결을 확인해 주세요."}</p>
          <button onClick={() => void load({ force: true })} className="rounded-full bg-primary px-5 py-2 text-white">
            다시 받기
          </button>
        </div>
      )}

      <ul className="mt-4 flex flex-col gap-4">
        {feed?.items.map((item) => (
          <NewsCard
            key={item.text}
            item={item}
            easy={easyByText[item.text]}
            handlers={handlers}
            explanation={job?.kind === "explain" && job.text === item.text ? undefined : explainedByText[item.text]}
            onMakeEasy={() => void makeEasy(item.text)}
            onExplain={() => void explain(item.text)}
            disabled={job !== null || model.status === "checking"}
          >
            {job?.text === item.text && (
              <div className="mt-3 rounded-2xl bg-primary/5 p-3">
                {/* 받는 중에는 글자만 — 반 토막 단어는 눌러도 의미가 없다. */}
                {job.preview &&
                  (job.kind === "explain" ? (
                    <div className="mb-3">
                      <MarkdownAnswer text={job.preview} scope="news-explain-preview" isStreaming />
                    </div>
                  ) : (
                    <p className="mb-2 font-ja text-lg text-gray-500">{job.preview}</p>
                  ))}
                <LoadingMascot
                  label={
                    downloadProgress !== null
                      ? `AI 모델을 받는 중... ${Math.round(downloadProgress * 100)}%`
                      : (busyLabel ?? (job.kind === "explain" ? "해석하고 설명을 쓰는 중..." : "쉬운 일본어로 바꾸는 중..."))
                  }
                />
              </div>
            )}
            {failedText === item.text && (
              <p className="mt-3 rounded-2xl bg-gray-50 p-3 text-sm text-gray-500">
                이번에는 제대로 만들지 못했어요. 한 번 더 눌러 보세요.
              </p>
            )}
            {notice?.text === item.text && <div className="-mx-4">{aiNotice}</div>}
          </NewsCard>
        ))}
      </ul>

      {feed && (
        <p className="mt-6 text-xs text-gray-400">
          출처:{" "}
          <a href={NEWS_SOURCE_URL} target="_blank" rel="noreferrer" className="text-info hover:underline">
            위키백과 일본어판 「最近の出来事」
          </a>{" "}
          (글쓴이는 문서의 편집 기록에) ·{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/deed.ko"
            target="_blank"
            rel="noreferrer"
            className="text-info hover:underline"
          >
            CC BY-SA 4.0
          </a>
          . 링크와 그림 표시를 뺐고, 「쉬운 일본어」는 이 글을 AI가 고쳐 쓴 것으로 같은 라이선스를 따릅니다.{" "}
          <Link to="/about" className="text-info hover:underline">
            데이터 출처 전체 보기
          </Link>
        </p>
      )}

      {dialogs}
      <PromptApiTroubleshootDialog error={troubleshootError} onClose={dismissTroubleshoot} />
    </div>
  );
}

function NewsCard({
  item,
  easy,
  explanation,
  handlers,
  onMakeEasy,
  onExplain,
  disabled,
  children,
}: {
  item: NewsItem;
  easy: EasyNews | undefined;
  explanation: NewsExplanation | undefined;
  handlers: ReturnType<typeof useSentenceDialogs>["handlers"];
  onMakeEasy: () => void;
  onExplain: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const [showKorean, setShowKorean] = useState(false);
  const [showExplanation, setShowExplanation] = useState(true);
  const [showArticles, setShowArticles] = useState(false);

  return (
    <li className="rounded-2xl border-2 border-gray-100 bg-white p-4">
      <p className="font-ja text-lg leading-loose">
        <ClickableSentence text={item.text} {...handlers} />
        <SentenceActions text={item.text} subject="소식 원문" translation={null} />
      </p>
      <SentenceGrammar text={item.text} />

      {easy && (
        <div className="mt-3 rounded-2xl bg-primary/5 p-3">
          <p className="text-xs text-gray-500">🌱 쉬운 일본어 · AI가 쓴 글이라 틀릴 수 있어요</p>
          <p className="mt-1 font-ja text-lg leading-loose">
            <ClickableSentence text={easy.japanese} {...handlers} />
            <SentenceActions text={easy.japanese} subject="쉬운 소식" translation={easy.korean || null} />
          </p>
          {easy.invented.length > 0 && (
            <p className="mt-2 rounded-xl bg-warning/15 px-3 py-2 text-xs text-gray-700">
              ⚠️ 원문에 없는 말이 있어요: <span className="font-ja">{easy.invented.join(", ")}</span>. 원문과 견줘 보세요.
            </p>
          )}
          {easy.korean &&
            (showKorean ? (
              <p className="mt-2 text-sm text-gray-600">{easy.korean}</p>
            ) : (
              <button onClick={() => setShowKorean(true)} className="mt-1 py-1 text-sm text-info">
                한국어 뜻 보기
              </button>
            ))}
        </div>
      )}

      {explanation && showExplanation && (
        <div className="mt-3 rounded-2xl bg-info/5 p-3">
          <p className="mb-2 text-xs text-gray-500">🔍 해석·설명 · AI가 쓴 글이라 틀릴 수 있어요</p>
          <MarkdownAnswer text={explanation.markdown} scope={`news-explain:${item.text}`} />
          {explanation.invented.length > 0 && (
            <p className="mt-2 rounded-xl bg-warning/15 px-3 py-2 text-xs text-gray-700">
              ⚠️ 해석에 원문에 없는 숫자가 있어요: {explanation.invented.join(", ")}. 원문과 견줘 보세요.
            </p>
          )}
          <button onClick={onExplain} disabled={disabled} className="mt-2 py-1 text-sm text-info disabled:opacity-40">
            다시 설명받기
          </button>
        </div>
      )}

      {children}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            if (explanation) setShowExplanation((v) => !v);
            else {
              setShowExplanation(true);
              onExplain();
            }
          }}
          disabled={!explanation && disabled}
          aria-expanded={explanation ? showExplanation : undefined}
          className="rounded-full bg-info/10 px-4 py-2 text-sm text-info disabled:opacity-40"
        >
          🔍 해석·설명{explanation ? (showExplanation ? " ▲" : " ▼") : ""}
        </button>
        <button
          onClick={onMakeEasy}
          disabled={disabled}
          className="rounded-full bg-primary/10 px-4 py-2 text-sm text-primary disabled:opacity-40"
        >
          🌱 {easy ? "다시 바꾸기" : "쉬운 일본어로"}
        </button>
        {item.articles.length > 0 && (
          <button
            onClick={() => setShowArticles((v) => !v)}
            aria-expanded={showArticles}
            className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-500"
          >
            위키백과 문서 {item.articles.length} {showArticles ? "▲" : "▼"}
          </button>
        )}
      </div>
      {showArticles && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {item.articles.map((title) => (
            <li key={title}>
              <a
                href={wikipediaUrl(title)}
                target="_blank"
                rel="noreferrer"
                className="block rounded-full border-2 border-gray-100 px-3 py-1 font-ja text-sm text-info"
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default NewsPage;
