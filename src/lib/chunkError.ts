/**
 * 페이지 청크(lazy import)를 못 받아서 난 오류인가.
 *
 * 배포로 파일 이름(해시)이 바뀐 뒤 열려 있던 탭이 옛 청크를 찾거나, 오프라인·서버가 잠깐
 * 끊겼을 때 난다. 코드 버그가 아니라 다시 받으면 풀리는 오류라, 화면은 react-router의
 * 개발자용 오류 대신 "다시 불러오기"를 보여주고 한 번은 알아서 새로고침한다.
 * 브라우저마다 문구가 다르다(Chrome·Safari·Firefox 순).
 */
const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS/i,
];

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return CHUNK_ERROR_PATTERNS.some((p) => p.test(message));
}

const RELOAD_KEY = "chunk-reload-at";
/** 이 안에 또 실패하면 다시 새로고침하지 않는다 — 진짜로 없는 파일이면 무한 새로고침이 된다. */
const RELOAD_GUARD_MS = 30_000;

/** 자동 새로고침을 해도 되는가(직전 자동 새로고침이 30초 안이면 아니다). 해도 되면 시각을 적는다. */
export function claimChunkReload(
  now: number,
  storage: Pick<Storage, "getItem" | "setItem">,
): boolean {
  const last = Number(storage.getItem(RELOAD_KEY));
  if (Number.isFinite(last) && last > 0 && now - last < RELOAD_GUARD_MS) return false;
  storage.setItem(RELOAD_KEY, String(now));
  return true;
}
