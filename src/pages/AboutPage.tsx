import { Link } from "react-router-dom";
import AdSlot from "../components/AdSlot";
import { AD_SLOTS } from "../lib/ads";
import NewBadge from "../components/NewBadge";
import { useUnseenUpdate } from "../hooks/useUnseenUpdate";
import { TOUR_FIRST_STOP_STEP } from "../lib/onboarding";
import { useGuidedTour } from "../stores/pageStateStore";

const SOURCES = [
  {
    name: "JMDict / JMDict_Extended",
    desc: "사전 뜻풀이·읽기·JLPT 급수·후리가나",
    license: "CC BY-SA (EDRDG)",
    url: "https://github.com/Bluskyo/JMDict_Extended",
  },
  {
    name: "한국어 위키낱말사전",
    desc: "단어의 한국어 뜻풀이 (kaikki.org 가공본)",
    license: "CC BY-SA 3.0",
    url: "https://kaikki.org/kowiktionary/",
  },
  {
    name: "KANJIDIC2",
    desc: "한자 음독·훈독·뜻·획수 · 부수의 뜻·한국 한자음",
    license: "CC BY-SA (EDRDG)",
    url: "https://github.com/scriptin/jmdict-simplified",
  },
  {
    name: "AnchorI/jlpt-kanji-dictionary",
    desc: "한자 JLPT 급수 매칭",
    license: "MIT",
    url: "https://github.com/AnchorI/jlpt-kanji-dictionary",
  },
  {
    name: "KanjiVG",
    desc: "한자 획순 벡터 경로 · 비슷한 한자/부품·부수 관계(부품 구조에서 계산)",
    license: "CC BY-SA 3.0",
    url: "https://github.com/KanjiVG/kanjivg",
  },
  {
    name: "prj-beatrice/japanese-hubert-base-phoneme-ctc-v3",
    desc: "오십음도 발음 게임의 기기 안 발음 판정 모델 (ONNX·fp16으로 변환해 사용)",
    license: "Apache-2.0",
    url: "https://huggingface.co/prj-beatrice/japanese-hubert-base-phoneme-ctc-v3",
  },
  {
    name: "위키백과 일본어판 「最近の出来事」",
    desc: "요즘 일본 소식의 원문 (페이지를 열 때 받아 옴 · 쉬운 일본어는 AI가 고쳐 쓴 글)",
    license: "CC BY-SA 4.0",
    url: "https://ja.wikipedia.org/wiki/Template:%E6%9C%80%E8%BF%91%E3%81%AE%E5%87%BA%E6%9D%A5%E4%BA%8B",
  },
];

function AboutPage() {
  const goToTourStep = useGuidedTour((s) => s.goTo);
  const unseenUpdate = useUnseenUpdate();

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Link to="/settings" className="text-info">
        ← 설정으로
      </Link>

      <div className="mt-4 flex items-center gap-3">
        <span className="text-4xl">🗻</span>
        <div>
          <h2 className="text-xl text-primary">김계승 일본어</h2>
          {/* **"Chrome 온디바이스 AI"라고만 쓰지 말 것.** 엔진은 둘이고(내장 Prompt API,
              직접 받는 Gemma 4) Chrome 전용 앱이 아니다 — aiCapability.ts의 안내 흐름과
              같은 이야기다. */}
          <p className="text-sm text-gray-400">브라우저 안에서 도는 AI로 공부하는 일본어 학습 웹앱</p>
        </div>
      </div>

      <p className="mt-4 text-sm text-gray-600">
        서비스 출시용이 아닌 개인 프로젝트입니다. 서버 없이 브라우저에서만 동작하며, 회화 연습과
        작문 첨삭 같은 생성형 기능에는 브라우저 안에서 도는 AI(Chrome 내장 Prompt API 또는 직접
        내려받은 Gemma 4)를 사용합니다. 입력한 문장도 학습 기록도 이 기기를 벗어나지 않습니다(오십음도 발음
        게임만 예외로, 발음 판정 모델을 아직 받지 못했으면 Chrome의 음성 인식이 목소리를 구글 서버로 보냅니다). 다만 이 사이트에는 Google
        광고가 붙어 있어 광고 쿠키가 쓰입니다 — 자세한 건{" "}
        <Link to="/privacy" className="text-info hover:underline">
          개인정보 처리방침
        </Link>
        에 있습니다.
        사전 뜻풀이·읽기·JLPT 급수·한자 정보처럼 정답이 정해진 내용은 AI가 만들지 않고, 아래 공개
        데이터셋을 가공한 정적 데이터에서만 가져옵니다.
      </p>

      {/* 화면 모드·백업은 설정(`/settings`)으로 옮겼다. 이 페이지는 설정 아래 칸이다(헤더 ⚙️ → 설정 → 정보). */}
      <h3 className="mt-6 text-sm font-bold text-gray-500">앱 둘러보기</h3>
      <button
        onClick={() => goToTourStep(TOUR_FIRST_STOP_STEP)}
        className="mt-2 w-full rounded-2xl border-2 border-gray-100 bg-white px-4 py-3 text-left text-gray-700"
      >
        🧭 페이지별 안내 다시 보기
      </button>

      <h3 className="mt-6 text-sm font-bold text-gray-500">데이터 출처</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {SOURCES.map((s) => (
          <li key={s.name} className="rounded-2xl border-2 border-gray-100 bg-white p-3">
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-info hover:underline"
            >
              {s.name}
            </a>
            <p className="mt-0.5 text-sm text-gray-500">{s.desc}</p>
            <p className="mt-0.5 text-xs text-gray-400">{s.license}</p>
          </li>
        ))}
      </ul>

      {/* 커리큘럼은 위 목록의 데이터셋이 아니라 직접 정리한 자료라 카드로 묶지 않고 따로 적는다.
          목표치가 공식 수치가 아니라는 점은 /curriculum 하단에도 같은 취지로 적혀 있다. */}
      <h3 className="mt-6 text-sm font-bold text-gray-500">학습 로드맵</h3>
      <p className="mt-2 rounded-2xl border-2 border-gray-100 bg-white p-3 text-sm text-gray-500">
        급수별 단원 구성과 문법 포인트는 위 데이터셋이 아니라 직접 정리한 자료입니다.{" "}
        <a
          href="https://www.jlpt.jp/e/about/levelsummary.html"
          target="_blank"
          rel="noreferrer"
          className="text-info hover:underline"
        >
          JLPT 공식 급수 기준
        </a>
        ,{" "}
        <a href="https://jlptsensei.com" target="_blank" rel="noreferrer" className="text-info hover:underline">
          jlptsensei
        </a>
        (문법 목록),{" "}
        <a
          href="https://migaku.com/blog/japanese/jlpt-vocabulary-lists"
          target="_blank"
          rel="noreferrer"
          className="text-info hover:underline"
        >
          migaku
        </a>
        (단어·한자 수)를 참고했습니다.
        <span className="mt-1 block text-xs text-gray-400">
          단어·한자 목표치는 JLPT가 공식 발표하는 수치가 아니라 통용되는 추정치이고, 문법도 각
          급수의 핵심만 추린 것이라 실제 시험 범위는 더 넓습니다.
        </span>
      </p>

      {/* 레벨 진단·단원 점검 문제 은행도 직접 만든 자료라 커리큘럼 옆에 같은 방식으로 적는다.
          README·scripts/data/README.md에도 같은 내용이 있다 — 바꾸면 셋 다. */}
      <h3 className="mt-6 text-sm font-bold text-gray-500">레벨 진단 문제</h3>
      <p className="mt-2 rounded-2xl border-2 border-gray-100 bg-white p-3 text-sm text-gray-500">
        레벨 진단과 단원 점검(선생님 /test)의 문법·독해·청해 문제는 위 커리큘럼의 문형을 바탕으로 직접
        만든 문제입니다. <b className="font-normal text-gray-700">JLPT 공식 문제가 아니며</b>, 기출 문제나 시판
        문제집의 문장을 옮기지 않았습니다. 어휘 뜻·한자 읽기 문제는 위 사전 데이터에서 만듭니다. 진단 결과도 공식
        급수 판정이 아니라 공부를 시작할 단계를 고르기 위한 추정입니다.
      </p>

      {/* 한자 훈음도 직접 정리한 자료 — README·scripts/data/README.md에도 같은 내용이 있다. 바꾸면 셋 다. */}
      <h3 className="mt-6 text-sm font-bold text-gray-500">한자 훈음</h3>
      <p className="mt-2 rounded-2xl border-2 border-gray-100 bg-white p-3 text-sm text-gray-500">
        앱의 한자 2,135자 전부의 훈음(水 → 물 수)과 「일본어에서는 주로」 메모는 직접 정리했습니다. 음은 KANJIDIC2의 한국
        한자음과 맞춰 보았고, 한국어 위키낱말사전(CC BY-SA)의 훈과 대조했습니다.
      </p>

      {/* 단어 뜻 바로잡기도 직접 정리한 자료 — README·scripts/data/README.md에도 같은 내용이 있다. 바꾸면 셋 다. */}
      <h3 className="mt-6 text-sm font-bold text-gray-500">단어 뜻 바로잡기</h3>
      <p className="mt-2 rounded-2xl border-2 border-gray-100 bg-white p-3 text-sm text-gray-500">
        단어의 한국어 뜻은 한국어 위키낱말사전에서 가져오지만, 대표 뜻이 빠졌거나 다른 단어의 뜻이 붙은 N5~N1 단어 109개는
        직접 바로잡았습니다(でも → 「하지만, 그래도」, する → 「하다」).
      </p>

      <p className="mt-4 rounded-2xl bg-gray-50 p-3 text-xs text-gray-400">
        사전 데이터: JMDict/KANJIDIC (EDRDG, CC BY-SA) · 한국어 뜻: 한국어 위키낱말사전 (CC BY-SA) ·
        JLPT 태그: JMDict_Extended,
        AnchorI/jlpt-kanji-dictionary (MIT) · 획순: KanjiVG (CC BY-SA)
      </p>

      <AdSlot slot={AD_SLOTS.aboutBottom} className="mt-6" />

      <p className="mt-3 text-center text-xs">
        <Link to="/changelog" className="text-info hover:underline">
          업데이트 내역{unseenUpdate && <NewBadge className="ml-1 align-middle" />}
        </Link>
        <span className="mx-2 text-gray-300">·</span>
        <Link to="/privacy" className="text-info hover:underline">
          개인정보 처리방침
        </Link>
      </p>
    </div>
  );
}

export default AboutPage;
