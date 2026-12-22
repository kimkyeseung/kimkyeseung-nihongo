import { useCallback, useState } from "react";
import type { KeyboardEvent } from "react";
import { motion } from "framer-motion";
import ClickableSentence from "../components/ClickableSentence";
import GemmaEngineNotice from "../components/GemmaEngineNotice";
import JapaneseSuggestionList from "../components/JapaneseSuggestionList";
import LoadingMascot from "../components/LoadingMascot";
import PromptApiUnsupportedNotice from "../components/PromptApiUnsupportedNotice";
import SentenceActions from "../components/SentenceActions";
import SentenceGrammar from "../components/SentenceGrammar";
import SpeakButton from "../components/SpeakButton";
import { useJapaneseInput } from "../hooks/useJapaneseInput";
import { useSentenceDialogs } from "../hooks/useSentenceDialogs";
import { useStickToBottom } from "../hooks/useStickToBottom";
import { useUserProfileStore } from "../stores/userProfileStore";
import { useConversationSessionStore } from "../stores/conversationSessionStore";
import { LEVELS, SCENARIOS, defaultConversationLevel, type Level, type Scenario } from "../lib/conversationPrompts";
import { useCurriculumStore } from "../stores/curriculumStore";
import { INLINE_VALUE_MAX_LENGTH } from "../lib/promptSafety";
import InputModeToggle from "../components/InputModeToggle";
import { useScriptInput, type InputScript } from "../hooks/useScriptInput";
import { useInputScriptPrefs } from "../stores/pageStateStore";

/** 고른 문자에 맞춘 예시. 일본어 모드에서 한글 안내만 뜨면 어색하다. */
const NAME_PLACEHOLDER: Record<InputScript, string> = {
  default: "이름을 입력하면 AI가 자기소개 등에서 불러줘요",
  ja: "なまえ (로마자로 치면 히라가나가 됩니다)",
};

function ScenarioPicker({
  onStart,
}: {
  onStart: (scenario: Scenario, level: Level) => void;
}) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const startLevel = useCurriculumStore((s) => s.startLevel);
  const [level, setLevel] = useState<Level | null>(() => defaultConversationLevel(startLevel));
  const name = useUserProfileStore((s) => s.name);
  const setName = useUserProfileStore((s) => s.setName);
  const nameScript = useInputScriptPrefs((s) => s.conversationName);
  const setNameScript = useInputScriptPrefs((s) => s.setConversationName);
  const toggleNameScript = useInputScriptPrefs((s) => s.toggleConversationName);
  const nameInput = useScriptInput<HTMLInputElement>(nameScript, name, setName, toggleNameScript);

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm text-gray-400">이름 (선택)</h3>
        <InputModeToggle value={nameScript} onChange={setNameScript} />
      </div>
      {/* value/onChange를 주지 않는다 — 값은 useScriptInput이 네이티브 리스너로 읽어
          store에 올린다(wanakana가 바꾼 값을 React 합성 onChange가 놓치기 때문). */}
      <input
        type="text"
        ref={nameInput.ref}
        maxLength={INLINE_VALUE_MAX_LENGTH}
        placeholder={NAME_PLACEHOLDER[nameScript]}
        className="mt-2 w-full rounded-2xl border-2 border-gray-100 px-4 py-3 font-mixed text-lg shadow-sm focus:border-primary/40 focus:outline-none"
      />

      <h3 className="mt-6 text-sm text-gray-400">시나리오 선택</h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            onClick={() => setScenario(s)}
            className={`rounded-2xl border-2 p-4 text-left ${
              scenario?.id === s.id ? "border-primary bg-primary/10" : "border-gray-100 bg-white"
            }`}
          >
            <span className="text-2xl">{s.emoji}</span>
            <p className="mt-1 font-bold">{s.label}</p>
          </button>
        ))}
      </div>

      <h3 className="mt-6 text-sm text-gray-400">레벨 선택</h3>
      <div className="mt-2 flex gap-2">
        {LEVELS.map((l) => (
          <button
            key={l.id}
            onClick={() => setLevel(l)}
            className={`flex-1 rounded-2xl border-2 py-3 font-bold ${
              level?.id === l.id ? "border-primary bg-primary/10 text-primary" : "border-gray-100 bg-white text-gray-500"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <button
        disabled={!scenario || !level}
        onClick={() => scenario && level && onStart(scenario, level)}
        className="btn-press mt-6 w-full rounded-2xl bg-primary py-3 font-bold text-white disabled:bg-gray-200"
        style={{ "--btn-shadow": "var(--color-primary-dark)" } as React.CSSProperties}
      >
        회화 시작하기
      </button>
    </div>
  );
}

function ConversationPage() {
  // 실제 LLM 세션/스트리밍은 Layout에 항상 마운트되는 ConversationSessionController가
  // 관리한다 — 이 페이지는 탭 전환으로 unmount돼도 대화가 끊기지 않도록 store를 구독하고
  // 액션을 호출만 하는 얇은 뷰다.
  const scenario = useConversationSessionStore((s) => s.scenario);
  const level = useConversationSessionStore((s) => s.level);
  const messages = useConversationSessionStore((s) => s.messages);
  const showFurigana = useConversationSessionStore((s) => s.showFurigana);
  const setShowFurigana = useConversationSessionStore((s) => s.setShowFurigana);
  const showCorrection = useConversationSessionStore((s) => s.showCorrection);
  const setShowCorrection = useConversationSessionStore((s) => s.setShowCorrection);
  const isStreaming = useConversationSessionStore((s) => s.isStreaming);
  const chatStatus = useConversationSessionStore((s) => s.chatStatus);
  const chatDownloadProgress = useConversationSessionStore((s) => s.chatDownloadProgress);
  const chatEngine = useConversationSessionStore((s) => s.chatEngine);
  const chatBusyLabel = useConversationSessionStore((s) => s.chatBusyLabel);
  const startConversation = useConversationSessionStore((s) => s.startConversation);
  const showTranslation = useConversationSessionStore((s) => s.showTranslation);
  const setShowTranslation = useConversationSessionStore((s) => s.setShowTranslation);
  const resetConversation = useConversationSessionStore((s) => s.resetConversation);
  const sendMessage = useConversationSessionStore((s) => s.sendMessage);

  const japaneseInput = useJapaneseInput<HTMLInputElement>();
  const { handlers: sentenceHandlers, dialogs: sentenceDialogs } = useSentenceDialogs("conversation");
  // 답변이 자라는 동안 목록을 바닥에 붙여 둔다(위로 올려 읽는 중이면 따라가지 않는다).
  const scrollRef = useStickToBottom<HTMLDivElement>(messages, isStreaming);

  const handleSend = useCallback(() => {
    const userText = japaneseInput.value.trim();
    if (!userText || isStreaming) return;
    japaneseInput.setValue("");
    sendMessage(userText);
  }, [japaneseInput.value, japaneseInput.setValue, isStreaming, sendMessage]);

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (japaneseInput.handleSuggestionKeyDown(e)) return;
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  }

  if (chatStatus === "checking") {
    return <p className="p-6 text-gray-400">AI 준비 상태 확인 중...</p>;
  }

  // Gemma 4를 고른 상태에서 못 쓰는 경우는 원인(모델 없음 / WebGPU 없음)도 해결법도 달라서
  // Prompt API 안내와 다른 화면을 보여준다.
  if (chatEngine === "gemma4" && (chatStatus === "model-missing" || chatStatus === "unsupported")) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h2 className="p-4 pb-0 text-xl text-primary sm:p-6 sm:pb-0">💬 회화 연습</h2>
        <GemmaEngineNotice reason={chatStatus} feature="회화 연습" />
      </div>
    );
  }

  // "unavailable"은 API 객체는 있는데 모델을 못 쓰는 상태다(Whale 등 크로미움 포크, 플래그 꺼짐).
  // 이걸 빼먹으면 화면은 멀쩡한데 보내는 순간 실패한다 — aiCapability.ts 주석 참고.
  if (chatStatus === "unsupported" || chatStatus === "unavailable") {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h2 className="p-4 pb-0 text-xl text-primary sm:p-6 sm:pb-0">💬 회화 연습</h2>
        <PromptApiUnsupportedNotice feature="회화 연습" />
      </div>
    );
  }

  if (!scenario || !level) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h2 className="p-4 pb-0 text-xl text-primary sm:p-6 sm:pb-0">💬 회화 연습</h2>
        <ScenarioPicker onStart={startConversation} />
      </div>
    );
  }

  // 설정(후리가나·문법 교정·번역)은 좁은 화면에선 대화 위·입력창 옆에, 넓은 화면에선 오른쪽 패널에 있다.
  // 같은 체크박스를 두 자리에 그리므로 한 벌로 만들어 둔다.
  const settingToggles = (
    <>
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={showFurigana} onChange={(e) => setShowFurigana(e.target.checked)} />
        후리가나 표시
      </label>
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={showCorrection} onChange={(e) => setShowCorrection(e.target.checked)} />
        문법 교정 보기
      </label>
    </>
  );

  return (
    // **넓은 화면(lg 이상)은 [대화 | 오른쪽 패널]이다.** 대화 폭은 읽기 좋은 너비(max-w-3xl)로 두고, 대화 위의
    // 설정 줄 두 개와 입력창 옆 "번역"을 패널로 옮겨 대화가 화면 높이를 다 쓴다. 좁은 화면은 예전 그대로다.
    <div className="mx-auto flex h-full w-full max-w-3xl lg:max-w-5xl lg:gap-6 lg:px-6">
      <div className="flex h-full min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 p-3 lg:hidden">
          <div className="flex items-center gap-2 text-sm">
            <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">
              {scenario.emoji} {scenario.label}
            </span>
            <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-500">{level.label}</span>
          </div>
          <button onClick={resetConversation} className="text-xs text-gray-400">
            다시 선택
          </button>
        </div>

        <div className="flex items-center gap-4 border-b border-gray-100 px-3 py-2 text-xs text-gray-500 lg:hidden">
          {settingToggles}
        </div>

        {/* Gemma 엔진 준비는 퍼센트가 없어서(모델을 GPU에 올리는 작업) 문구만 보여준다. */}
        {chatBusyLabel && (
          <div className="p-3">
            <LoadingMascot label={chatBusyLabel} />
          </div>
        )}

        {chatDownloadProgress !== null && (
          <div className="p-3 text-xs text-gray-400">
            모델 다운로드 중... {Math.round(chatDownloadProgress * 100)}%
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${chatDownloadProgress * 100}%` }}
              />
            </div>
          </div>
        )}

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-3">
          {messages.length === 0 && (
            <p className="mt-4 text-center text-sm text-gray-300">
              일본어로 말을 걸어보세요! 🗻
            </p>
          )}
          <div className="flex flex-col gap-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`max-w-[80%] rounded-2xl px-4 py-2 font-ja ${
                    m.role === "user" ? "bg-primary text-white" : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {m.role === "assistant" && m.text === "" && isStreaming ? (
                    <LoadingMascot />
                  ) : m.role === "assistant" ? (
                    <>
                      <ClickableSentence
                        text={m.text}
                        showFurigana={showFurigana}
                        {...sentenceHandlers}
                      />
                      <SentenceActions text={m.text} subject="상대 문장" translation={m.translation} />
                      {/* 사전에 없는 것(문형)은 커리큘럼이 들고 있다 — 걸리는 게 없으면 안 그린다. */}
                      <SentenceGrammar text={m.text} />
                    </>
                  ) : (
                    <>
                      {m.text}
                      <SpeakButton
                        text={m.text}
                        label="내 문장 발음 듣기"
                        tone="onPrimary"
                        className="ml-1"
                      />
                    </>
                  )}
                </motion.div>
                {m.role === "user" && (m.correction || m.correctionLoading) && (
                  <p className="mt-1 max-w-[80%] rounded-xl bg-info/10 px-3 py-1 text-xs text-info">
                    {m.correctionLoading ? "문법 확인 중..." : m.correction}
                  </p>
                )}
                {/* 번역은 AI 대사에만 붙인다 — 내가 쓴 문장은 뜻을 이미 알고 쓴 것이다. */}
                {m.role === "assistant" && showTranslation && (m.translation || m.translationLoading) && (
                  <p className="mt-1 max-w-[80%] px-1 text-sm text-gray-500">
                    {m.translationLoading ? "번역 중..." : m.translation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-2 border-t border-gray-100 p-3">
          <div className="relative flex-1">
            <input
              ref={japaneseInput.ref}
              defaultValue=""
              onFocus={() => japaneseInput.setShowSuggestions(true)}
              onBlur={() => setTimeout(() => japaneseInput.setShowSuggestions(false), 150)}
              onKeyDown={handleKeyDown}
              placeholder="日本語でメッセージを入力..."
              className="w-full rounded-2xl border-2 border-gray-100 px-4 py-2 font-ja focus:border-primary/40 focus:outline-none"
            />
            {japaneseInput.showSuggestions && (
              <JapaneseSuggestionList
                suggestions={japaneseInput.suggestions}
                activeIndex={japaneseInput.activeIndex}
                onSelect={japaneseInput.selectSuggestion}
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowTranslation(!showTranslation)}
            aria-pressed={showTranslation}
            title="AI 대사의 한국어 번역 보기"
            className={`shrink-0 rounded-2xl border-2 px-3 py-2 text-sm font-bold lg:hidden ${
              showTranslation
                ? "border-info bg-info/10 text-info"
                : "border-gray-100 bg-white text-gray-400"
            }`}
          >
            번역
          </button>
          <button
            onClick={handleSend}
            disabled={!japaneseInput.value.trim() || isStreaming}
            className="rounded-2xl bg-primary px-5 py-2 font-bold text-white disabled:bg-gray-200"
          >
            전송
          </button>
        </div>
      </div>

      <aside className="hidden w-64 shrink-0 flex-col gap-4 py-6 lg:flex">
        <div className="rounded-3xl border-2 border-primary/10 bg-white p-4 shadow-sm">
          <p className="text-xs text-gray-400">지금 대화</p>
          <p className="mt-2 text-lg">
            {scenario.emoji} {scenario.label}
          </p>
          <span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500">
            {level.label}
          </span>
          <button
            onClick={resetConversation}
            className="mt-4 w-full rounded-2xl bg-gray-100 py-2 text-sm text-gray-500 hover:bg-gray-50"
          >
            다시 선택
          </button>
        </div>

        <div className="flex flex-col gap-3 rounded-3xl border-2 border-primary/10 bg-white p-4 text-sm text-gray-600 shadow-sm">
          <p className="text-xs text-gray-400">보기</p>
          {settingToggles}
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={showTranslation} onChange={(e) => setShowTranslation(e.target.checked)} />
            상대 대사 번역
          </label>
        </div>

        <p className="px-2 text-xs leading-relaxed text-gray-400">
          상대 문장의 단어를 누르면 뜻이, ⋮ 메뉴에서 발음·단어장에 담기·선생님에게 묻기가 나와요.
        </p>
      </aside>

      {sentenceDialogs}
    </div>
  );
}

export default ConversationPage;
