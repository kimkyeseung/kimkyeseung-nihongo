// 설정의 강조색·글꼴을 화면에 입힌다(DOM을 만지는 쪽 — 계산은 appSettings.ts).
//
// **첫 페인트는 index.html의 인라인 스크립트가 맡는다** — React가 뜬 뒤에 칠하면 분홍을 고른 사람에게
// 연두 화면이 한 번 번쩍인다. 그 스크립트는 프리셋 표를 import할 수 없어서, 여기서 계산이 끝난 값을
// `app-look`(localStorage)에 따로 적어 두고 그 스크립트는 그대로 칠하기만 한다. **`AppLook` 모양이나
// 키를 바꾸면 index.html도 고칠 것.**
import { LOOK_STORAGE_KEY, type AppLook } from "./appSettings";

const FONT_LINK_ID = "app-font";

export function applyLook(look: AppLook): void {
  const root = document.documentElement;
  root.style.setProperty("--color-primary", look.primary);
  root.style.setProperty("--color-primary-dark", look.primaryDark);
  root.style.setProperty("--font-ko-family", `"${look.koFamily}"`);
  root.style.setProperty("--font-ja-family", `"${look.jaFamily}"`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", look.primary);

  let link = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
  if (look.fontHref) {
    if (!link) {
      link = document.createElement("link");
      link.id = FONT_LINK_ID;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    if (link.href !== look.fontHref) link.href = look.fontHref;
  } else {
    link?.remove();
  }

  try {
    localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify(look));
  } catch {
    // 저장소를 못 쓰면 다음 첫 페인트만 기본색이다.
  }
}

/** 지금 강조색(hex) — canvas처럼 CSS 변수를 못 읽는 자리용(confetti). */
export function currentPrimaryColor(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
  return v || "#58cc02";
}
