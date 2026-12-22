import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import AdSlot from "../components/AdSlot";
import { AD_SLOTS } from "../lib/ads";
import AssetLoadingBar from "../components/AssetLoadingBar";
import GemmaModelCard from "../components/GemmaModelCard";
import TodayPlanCard from "../components/TodayPlanCard";
import NewBadge from "../components/NewBadge";
import { useUnseenUpdate } from "../hooks/useUnseenUpdate";
import { useAssetPreload } from "../hooks/useAssetPreload";
import { useAiCapability } from "../hooks/useAiCapability";
import { useLessonEntry, useTodayActions } from "../hooks/useCurriculumPlan";
import { useGemmaModel } from "../hooks/useGemmaModel";
import { homeStage, planHomeStart } from "../lib/dailyPlan";
import { useCurriculumStore } from "../stores/curriculumStore";
import { useGamificationStore } from "../stores/gamificationStore";
import { useTeacherChatStore } from "../stores/teacherChatStore";

const HERO_IMAGE_SRC = `${import.meta.env.BASE_URL}hero.png`;

const FEATURES = [
  {
    to: "/gojuon",
    icon: "あ",
    title: "오십음도",
    desc: "히라가나·가타카나를 눌러 듣고 따라 읽기",
    needsAi: false,
  },
  {
    to: "/dictionary",
    icon: "📖",
    title: "사전",
    desc: "한자·가나·로마자·뜻 어느 쪽으로 검색해도 OK",
    needsAi: false,
  },
  {
    to: "/kanji",
    icon: "漢",
    title: "한자",
    desc: "JLPT 급수별 획순 애니메이션과 읽기 퀴즈",
    needsAi: false,
  },
  {
    to: "/wordbook",
    icon: "🗂️",
    title: "단어장",
    desc: "스와이프로 복습하는 나만의 단어 카드",
    needsAi: false,
  },
  // needsAi: 브라우저 안에서 도는 LLM이 있어야 쓸 수 있는 기능. 카드 우측 상단에 대각선
  // 리본으로 표시한다 — 들어가서야 "지원하지 않는 브라우저" 안내를 보는 것보다 낫다.
  // (실제로 못 쓰는지 여부는 여기서 판단하지 않는다. 그건 aiCapability.ts가 각 페이지에서
  //  하는 일이고, 여기 리본은 "이건 AI 기능이다"라는 분류 표시다.)
  {
    to: "/conversation",
    icon: "💬",
    title: "회화",
    desc: "상황별 롤플레이와 문법 교정",
    needsAi: true,
  },
  {
    to: "/writing",
    icon: "✏️",
    title: "작문",
    desc: "쓴 문장을 고쳐주고 어디가 달라졌는지 표시",
    needsAi: true,
  },
  {
    to: "/teacher",
    icon: "🧑‍🏫",
    title: "선생님",
    desc: "문법·표현을 한국어로 물어보고 예문까지",
    needsAi: true,
  },
  {
    to: "/news",
    icon: "📰",
    title: "요즘 일본 소식",
    desc: "일본 뉴스를 후리가나와 단어 뜻으로 읽기",
    needsAi: false,
  },
] as const;

const POINTS = [
  {
    icon: "🔒",
    title: "서버 없이 내 브라우저 안에서",
    desc: "회화·작문 첨삭·선생님 답변은 브라우저 안에서 도는 AI가 처리합니다. Chrome 내장 AI나 직접 받은 Gemma 4 중 하나를 쓰며, 입력한 문장은 어디로도 전송되지 않습니다.",
  },
  {
    icon: "📚",
    title: "사전 정보는 AI가 지어내지 않습니다",
    desc: "뜻풀이·읽기·JLPT 급수·획순은 JMDict·KANJIDIC2·KanjiVG를 가공한 정적 데이터에서만 가져옵니다.",
  },
  {
    icon: "🔥",
    title: "매일 조금씩, 스트릭과 뱃지로",
    desc: "학습을 마칠 때마다 XP가 쌓이고 연속 학습일이 올라갑니다. 조건을 채우면 뱃지를 얻습니다.",
  },
] as const;

/**
 * 이 브라우저에서 AI 기능이 왜 안 되는지 시작 영역 근처에서 한 줄로 알린다. 모델 받기 카드는 기능 소개 아래로 내려갔으니,
 * 이 줄이 없으면 AI를 못 쓰는 사람은 회화에 들어가 봐야 안다. 확정 전(null)에는 아무것도 단정하지 않는다.
 */
function HomeAiNotice() {
  const capability = useAiCapability();
  const { status } = useGemmaModel();
  if (!capability || capability.path === "builtin-ready" || status === "installed") return null;
  return (
    <p className="rounded-2xl bg-white/70 px-4 py-2.5 text-center text-sm text-gray-500">
      💡 {capability.path === "gemma-required" ? "회화·작문·선생님 설명은 AI 모델을 받으면 쓸 수 있어요." : "이 브라우저에서는 회화·작문·선생님 설명을 쓸 수 없어요."}{" "}
      나머지는 바로 쓸 수 있어요.{" "}
      <a href="#ai-model" className="whitespace-nowrap text-info underline underline-offset-2">
        자세히 ↓
      </a>
    </p>
  );
}

/**
 * 대문. **누가 왔느냐에 따라 먼저 보여 주는 것이 다르다**(`homeStage`).
 * - 처음 옴: 그림·소개 → 단계 고르기(버튼이 없다 — 고르는 것이 시작이다).
 * - 단계만 고름: 오늘의 수업 버튼과 단원 목표.
 * - 공부한 적 있음: 작은 그림·연속 기록 → 오늘의 수업 버튼 → 오늘의 학습. 소개는 뺀다.
 */
function HomePage() {
  const preload = useAssetPreload();
  const streak = useGamificationStore((s) => s.streak);
  const xp = useGamificationStore((s) => s.xp);
  const returning = xp > 0;
  const unseenUpdate = useUnseenUpdate();
  const hasStartLevel = useCurriculumStore((s) => s.startLevel) !== null;
  const stage = homeStage({ returning, hasStartLevel });
  const actions = useTodayActions();
  const lesson = useLessonEntry();
  const requestQuestion = useTeacherChatStore((s) => s.requestQuestion);
  const start = planHomeStart({ hasStartLevel, returning, actions, lesson });

  return (
    // 대문은 다크 모드에서도 밝게 둔다(force-light) — 그림의 크림색 배경이 페이지 배경과 같아야
    // 경계가 안 보인다(index.css 주석).
    <div className="force-light min-h-svh bg-[#faf4e4]">
      {/* 그림의 배경색이 페이지 배경(#faf4e4)과 정확히 같아서 테두리·모서리 없이 좌우 여백
          바깥까지 꽉 채워도 경계가 보이지 않는다 — 그림이 배경에 그대로 이어지는 효과. */}
      <motion.img
        src={HERO_IMAGE_SRC}
        alt="김계승 일본어 — 마네키네코와 후지산, 히라가나 말풍선이 그려진 대문 그림"
        width={1536}
        height={1024}
        // 다시 온 사람은 이미 아는 그림이다 — 375px에서 첫 화면의 약 30%를 차지해 할 일을 밀어냈다.
        className={`mx-auto block w-full ${stage === "returning" ? "max-w-56" : "max-w-3xl"}`}
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      />

      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-6 sm:px-6 sm:pb-10">
        <section className="text-center">
          {stage === "returning" ? (
            <p className="inline-block rounded-full bg-white px-4 py-1.5 text-sm text-gray-500">
              🔥 {streak}일 연속 · ⭐ {xp} XP — 다시 오셨네요!
            </p>
          ) : (
            <>
              <h1 className="text-3xl text-primary sm:text-4xl">혼자서, 매일 조금씩 일본어</h1>
              {stage === "new" && (
                <p className="mt-2 text-gray-600">
                  오십음도부터 한자 획순, 회화·작문 첨삭과 선생님에게 질문까지.
                  <br className="hidden sm:inline" /> 설치도 로그인도 없이 브라우저 하나로 하는 일본어 학습.
                </p>
              )}
            </>
          )}
        </section>

        <section className="flex flex-col gap-3 empty:hidden">
          {/* 로딩이 끝나지 않아도 넘어갈 수 있게 둔다 — 못 받은 데이터는 그 페이지에서 다시 받는다.
              시작 단계를 고르기 전의 처음 온 사람에게는 버튼이 없다 — 바로 아래 단계 고르기가 시작이다(planHomeStart). */}
          {start && (
            <Link
              to={start.to}
              onClick={() => {
                if (start.teacherQuestion) requestQuestion(start.teacherQuestion);
              }}
              className="btn-press animate-pop flex flex-col items-center justify-center rounded-2xl bg-primary px-6 py-4 text-xl text-white"
              style={{ ["--btn-shadow" as string]: "rgb(0 0 0 / 0.25)" }}
            >
              <span>▶ {start.label}</span>
              {start.hint && <span className="mt-0.5 font-mixed text-sm">{start.hint}</span>}
            </Link>
          )}
          {stage === "chosen" && lesson?.goal && (
            <p className="text-center font-mixed text-sm text-gray-600">이번 단원 목표: {lesson.goal}</p>
          )}
          {stage === "chosen" && (
            <Link to="/curriculum" className="text-center text-xs text-info hover:underline">
              전체 로드맵 · 단계 바꾸기
            </Link>
          )}
          <HomeAiNotice />
        </section>

        {/* 처음 온 사람은 여기서 단계를 고른다. 다시 온 사람은 오늘 할 일을 본다. 단계만 고른 사람은 위 버튼 하나면 된다 —
            같은 단원 이야기를 카드로 또 하면 할 일이 흐려진다. */}
        {stage !== "chosen" && <TodayPlanCard />}

        {/* 하단 네비에 없는 페이지라 공부하던 사람이 찾을 자리가 여기뿐이다. 처음 온 사람에게는 아래 기능 목록으로 충분하다. */}
        {stage !== "new" && (
          <Link to="/news" className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-gray-700">
            <span className="text-2xl leading-none">📰</span>
            <span className="flex-1">
              <span className="block">요즘 일본 소식</span>
              <span className="block text-sm text-gray-500">후리가나와 쉬운 일본어로 읽어 보기</span>
            </span>
            <span className="text-gray-400">→</span>
          </Link>
        )}

        {/* 다른 브라우저의 백업을 가져오려는 사람은 공부를 시작하기 전에 찾는다. 복원은 /settings에만 있어서, 이 줄이
            없으면 대문에서 찾을 길이 없다(실제로 보고받았다). 공부 기록이 생기면 뺀다 — 되돌리면 그 기록이 덮인다. */}
        {stage !== "returning" && (
          <p className="text-center text-sm text-gray-500">
            다른 브라우저에서 쓰던 기록이 있나요?{" "}
            <Link to="/settings#backup" className="whitespace-nowrap py-2 text-info underline underline-offset-2">
              백업에서 되돌리기 →
            </Link>
          </p>
        )}

        <AssetLoadingBar ratio={preload.ratio} finished={preload.finished} hasError={preload.hasError} />

        <section>
          <h2 className="text-lg text-gray-700">무엇을 할 수 있나요</h2>
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.to}>
                <Link
                  to={f.to}
                  // AI 카드는 리본과 같은 색 1px 외곽선으로 한 번 더 묶어준다. 테두리(border-4)는
                  // 흰색이라 그대로 두고 outline을 쓴다 — outline은 박스 바깥에 그려져서
                  // 레이아웃을 밀지 않으므로 AI 카드만 크기가 달라지는 일이 없다.
                  className={`btn-press relative flex h-full items-start gap-3 overflow-hidden rounded-2xl border-4 border-white bg-white p-4 hover:border-primary/30 ${
                    f.needsAi ? "outline-1 outline-info" : ""
                  }`}
                  style={{ ["--btn-shadow" as string]: "rgb(0 0 0 / 0.08)" }}
                >
                  {/* 모서리를 가로지르는 대각선 리본. 카드 바깥으로 삐져나온 양끝은 부모의
                      overflow-hidden이 잘라낸다 — 그래서 카드 너비가 1단/2단으로 바뀌어도
                      오른쪽 끝에 그대로 붙어 있는다(위치를 right 기준으로만 잡았다).

                      **top과 right는 짝이다 — 하나만 고치면 안 된다.** 회전 중심이 우상단
                      모서리에서 가로·세로로 같은 거리에 있어야 띠가 모서리를 대칭으로 가른다.
                      어긋나면 한쪽 끝이 카드 밖에서 안 잘리고 **안쪽에서 끝나 대각선 슬래시처럼
                      보인다**(실제로 그렇게 나왔다). 지금 값:
                        가로 = w/2 + right = 144/2 + (-48) = 24px
                        세로 = top + 높이/2 = 15 + 19/2 ≈ 24px  (높이 19px = 10px 글자 + py-0.5)
                      이 거리(24px)가 곧 모서리를 얼마나 깊게 자르는지다 — 줄이면 띠가 짧아지고
                      모서리 쪽으로 붙는다. 대신 보이는 길이(24×2×√2 ≈ 68px)가 글자보다
                      짧아지면 안 된다. 글자 크기를 바꾸면 높이가 달라지므로 top도 다시 계산할 것. */}
                  {f.needsAi && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute top-[15px] -right-12 w-36 rotate-45 bg-info py-0.5 text-center text-[10px] font-bold text-white"
                    >
                      AI 필요
                    </span>
                  )}
                  <span className="text-2xl leading-none font-ja">{f.icon}</span>
                  <span className="flex-1">
                    <span className="block text-gray-800">{f.title}</span>
                    <span className="mt-0.5 block text-sm text-gray-500">{f.desc}</span>
                  </span>
                  {/* 리본은 aria-hidden(회전된 장식)이라 읽어주는 텍스트를 따로 둔다. */}
                  {f.needsAi && <span className="sr-only">— 브라우저 안 AI가 필요한 기능</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 큰 다운로드 권유는 할 일 뒤에 둔다. AI를 못 쓰는 사람은 위의 한 줄(HomeAiNotice)이 여기로 데려온다. */}
        <div id="ai-model" className="scroll-mt-4">
          <GemmaModelCard />
        </div>

        {/* 소개는 처음 보는 사람 몫이다. */}
        {stage !== "returning" && (
          <section>
            <h2 className="text-lg text-gray-700">이런 점이 다릅니다</h2>
            <ul className="mt-3 flex flex-col gap-3">
              {POINTS.map((p) => (
                <li key={p.title} className="flex gap-3 rounded-2xl bg-white/70 p-4">
                  <span className="text-2xl leading-none">{p.icon}</span>
                  <div>
                    <p className="text-gray-800">{p.title}</p>
                    <p className="mt-0.5 text-sm text-gray-500">{p.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 광고는 소개를 다 읽은 뒤, 푸터 바로 위에만 둔다 — CTA·오늘의 학습 근처에 두면
            "시작하기"를 누르려던 손이 광고를 누른다. */}
        <AdSlot slot={AD_SLOTS.homeBottom} />

        <footer className="pb-2 text-center text-xs text-gray-400">
          <p>
            사전 데이터: JMDict / KANJIDIC2 (EDRDG, CC BY-SA) · 획순: KanjiVG (CC BY-SA)
          </p>
          <Link to="/about" className="mt-1 inline-block text-info hover:underline">
            데이터 출처 및 라이선스 자세히 보기
          </Link>
          <span className="mx-2 text-gray-300">·</span>
          <Link to="/changelog" className="mt-1 inline-block text-info hover:underline">
            업데이트 내역{unseenUpdate && <NewBadge className="ml-1 align-middle" />}
          </Link>
        </footer>
      </div>
    </div>
  );
}

export default HomePage;
