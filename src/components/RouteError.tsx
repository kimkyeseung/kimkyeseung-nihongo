import { useEffect } from "react";
import { Link, useRouteError } from "react-router-dom";
import { claimChunkReload, isChunkLoadError } from "../lib/chunkError";

/**
 * 라우트에서 난 오류 화면 — react-router 기본값("Unexpected Application Error! 💿 Hey developer")
 * 대신 보여준다. 페이지 라우트를 감싼 경로 없는 라우트에 걸어 두므로 헤더·하단 네비는 남는다.
 *
 * 흔한 경우는 **페이지 청크를 못 받은 것**이다(배포 뒤 옛 탭·오프라인·서버가 잠깐 끊김). 그건
 * 다시 받으면 풀리므로 온라인이면 한 번은 알아서 새로고침한다(`claimChunkReload`가 30초에 한 번으로
 * 막는다 — 진짜로 없는 파일이면 무한 새로고침이 된다).
 */
export default function RouteError() {
  const error = useRouteError();
  const chunk = isChunkLoadError(error);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  useEffect(() => {
    if (!chunk || offline) return;
    try {
      if (claimChunkReload(Date.now(), sessionStorage)) window.location.reload();
    } catch {
      // sessionStorage를 못 쓰면(사생활 보호 모드 등) 자동 새로고침 없이 버튼만 보여준다.
    }
  }, [chunk, offline]);

  if (!chunk) console.error(error);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="text-5xl" aria-hidden>
        {offline ? "📡" : "😿"}
      </div>
      <h1 className="text-xl font-bold text-gray-700">
        {offline
          ? "인터넷에 연결되어 있지 않아요"
          : chunk
            ? "화면을 불러오지 못했어요"
            : "문제가 생겼어요"}
      </h1>
      <p className="text-sm text-gray-500">
        {offline
          ? "연결된 뒤 다시 불러와 주세요. 한 번 열어 본 화면은 오프라인에서도 열려요."
          : chunk
            ? "앱이 새 버전으로 바뀌었거나 잠깐 연결이 끊겼어요. 다시 불러오면 돼요."
            : "다시 불러와도 계속되면 대문으로 돌아가 주세요."}
      </p>
      <div className="mt-2 flex gap-2">
        <Link to="/" className="rounded-full px-4 py-2 text-sm text-gray-500">
          대문으로
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-press rounded-full bg-primary px-4 py-2 text-sm font-bold text-white"
          style={{ "--btn-shadow": "var(--color-primary-dark)" } as React.CSSProperties}
        >
          다시 불러오기
        </button>
      </div>
    </div>
  );
}
