import { useEffect } from "react";
import { SITE_NAME, SITE_ORIGIN } from "../lib/kanjiSeo";

/**
 * 이 화면이 떠 있는 동안 탭 제목과 canonical을 바꾼다. 떠나면 기본 제목("김계승 일본어")으로 돌리고 canonical은
 * 지운다 — index.html에는 canonical이 없다(모든 앱 주소에 나가는 파일이라 kanjiPages.ts 주석 참고).
 *
 * 지금은 한자 페이지만 쓴다. 검색엔진용 정적 페이지(`/kanji/水`)는 제목·canonical을 HTML에 갖고 오는데, 앱이 뜨면서
 * `/kanji?k=水`로 넘어간다. **구글은 JS를 돌린 뒤의 제목을 쓰므로** 앱도 같은 제목을 적어야 하고(`kanjiSeo.ts`의 같은
 * 함수), 반대로 다른 탭으로 옮긴 뒤까지 「水」 제목이 남으면 안 된다. title이 null이면 아무것도 안 바꾼다
 * (떠나는 중인 페이지가 다음 페이지의 주소를 보고 있을 때).
 */
export function useSeoHead(title: string | null, path: string | null) {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (path) {
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.appendChild(link);
      }
      link.href = SITE_ORIGIN + path;
    } else {
      link?.remove();
    }
    return () => {
      document.title = SITE_NAME;
      document.head.querySelector('link[rel="canonical"]')?.remove();
    };
  }, [title, path]);
}
