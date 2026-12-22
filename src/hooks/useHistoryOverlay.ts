import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * 시트·다이얼로그를 **방문 기록 한 칸**으로 여는 훅 — 뒤로가기가 페이지가 아니라 시트를 닫게.
 *
 * 예전엔 단어 상세의 한자 칩·문장 속 단어처럼 주소에 안 싣는 시트를 로컬 state로 열어서, 시트를 연 채
 * 뒤로가기를 누르면 **시트 밑의 페이지째** 빠져나갔다(사전 → 단어 상세 → 한자 칩 → 뒤로 = 사전, 실제로
 * 보고받았다). 지금은 연 값을 `location.state`에 싣고 같은 주소로 한 칸 쌓는다.
 *
 * - `open(v)` — 한 칸 쌓는다. 이미 열려 있을 때 다시 부르면(관련 한자로 건너가기) **또 한 칸** 쌓아서
 *   뒤로가기가 앞 글자로 돌아온다.
 * - `close()` — 쌓은 칸 수만큼 한 번에 되돌린다(× 버튼은 건너간 글자들을 하나씩 되감지 않고 닫는다).
 *   쌓은 기록이 없으면(새로고침 뒤 등) 표시만 지운다.
 * - `scope`는 **이 시트가 화면의 어느 자리 것인지** 부르는 쪽이 정하는 이름이다. 두 가지를 지킬 것:
 *   ① 한 화면에 같이 뜨는 자리끼리 달라야 한다(선생님 답변마다) — 같으면 시트 두 개가 함께 열린다.
 *   ② 페이지를 나갔다 와도 같아야 한다 — 예전엔 `useId`였는데 다시 마운트되면 바뀌어서, 시트에서 단어 상세로
 *   갔다가 뒤로 와도 시트가 안 떴다(콘솔은 조용하다).
 */
export function useHistoryOverlay(name: string, scope: string) {
  const location = useLocation();
  const navigate = useNavigate();
  const key = `overlay:${name}:${scope}`;
  const depthKey = `${key}:depth`;
  const state = (location.state && typeof location.state === "object" ? location.state : {}) as Record<
    string,
    unknown
  >;
  const raw = state[key];
  const value = typeof raw === "string" ? raw : null;
  const depth = typeof state[depthKey] === "number" ? (state[depthKey] as number) : 0;
  const here = location.pathname + location.search;

  const open = useCallback(
    (next: string) => navigate(here, { state: { ...state, [key]: next, [depthKey]: depth + 1 } }),
    // state는 렌더마다 새 객체지만 location.state가 바뀔 때만 내용이 바뀐다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate, here, location.state, key, depthKey, depth]
  );

  const close = useCallback(() => {
    if (depth > 0) {
      navigate(-depth);
      return;
    }
    const rest = { ...state };
    delete rest[key];
    delete rest[depthKey];
    navigate(here, { replace: true, state: rest });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, here, location.state, key, depthKey, depth]);

  return { value, open, close };
}
