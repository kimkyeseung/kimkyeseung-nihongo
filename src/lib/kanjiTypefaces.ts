// 한자 상세의 「서체 보기」 — 같은 글자가 책·간판·손글씨에서 어떻게 달라 보이는지.
//
// 글꼴은 Google Fonts에서 **그 한 글자만** 잘라 받는다(`text=`, 글꼴마다 1KB 안팎). 통째로 부르면 CJK라 글꼴마다
// 수 MB다. `<link>`가 아니라 CSS를 읽어 `FontFace`로 올리는 이유: `text=` 응답에는 unicode-range가 없어서, 설정에서
// 고른 글꼴(Klee One 등)과 이름이 같으면 "한 글자뿐인 조각"이 화면 글꼴을 가로챈다. 그래서 이름도 따로 붙인다.

export type KanjiTypeface = {
  id: string;
  /** 화면에 보이는 종류 이름 */
  label: string;
  /** Google Fonts의 글꼴 이름 */
  family: string;
  weight: number;
  /** 어디서 보는 글씨인지 한 줄 */
  seenIn: string;
  /** 이 글꼴에 없는 앱 한자 — 그대로 두면 다른 글꼴로 조용히 바뀌어 보이므로 그 글자에선 뺀다. */
  missing?: string;
  /** 글자 자체가 테두리·입체로 그려져 효과를 가려 써야 하는 서체 */
  busy?: boolean;
  /** 속이 빈 테두리만 남기면 못 알아보는 서체(도트체의 愛) */
  noOutline?: boolean;
};

/**
 * **일본어 글꼴만 넣는다.** 중국어·한국어용은 자형이 다르다(言의 첫 획이 점이 된다).
 * `missing`은 2026-12-22에 앱 한자 2,135자를 전부 요청해 글꼴의 cmap과 대조한 결과다. 글꼴을 더할 때도 같은 식으로 잴 것.
 */
export const KANJI_TYPEFACES: KanjiTypeface[] = [
  { id: "textbook", label: "교과서체", family: "Klee One", weight: 600, seenIn: "교과서·학습지 — 손으로 쓸 때의 기준" },
  // 둥근 손글씨(마루모지). Yomogi·Zen Kurenaido는 교과서체(Klee One)와 나란히 두면 거의 같아 보여서 이쪽을 골랐다.
  { id: "handwriting", label: "손글씨체", family: "Hachi Maru Pop", weight: 400, seenIn: "친구 쪽지·다이어리 — 동글동글하게 쓴 손글씨", missing: "塡頰" },
  { id: "mincho", label: "명조", family: "Noto Serif JP", weight: 800, seenIn: "신문·책 — 가로획이 가는 글씨" },
  { id: "gothic", label: "고딕", family: "Noto Sans JP", weight: 500, seenIn: "휴대폰 화면·표지판" },
  { id: "maru", label: "둥근 고딕", family: "Kosugi Maru", weight: 400, seenIn: "안내문·앱 — 획 끝이 둥근 글씨", missing: "塡頰" },
  { id: "brush", label: "붓글씨", family: "Yuji Syuku", weight: 400, seenIn: "가게 간판·메뉴판·연하장" },
  { id: "display", label: "굵은 장식체", family: "Dela Gothic One", weight: 400, seenIn: "포스터·영상 제목" },
];

/** 마지막 칸의 「깜짝 서체」 — 열 때마다 이 중 하나(사용자 요청). 여기도 앱 한자 전부를 대조했다. */
export const SURPRISE_TYPEFACES: KanjiTypeface[] = [
  { id: "blob", label: "말랑말랑체", family: "Potta One", weight: 400, seenIn: "과자 봉지·예능 자막", missing: "塡頰" },
  { id: "block", label: "입체 블록체", family: "Rampart One", weight: 400, seenIn: "만화 제목·행사 포스터", busy: true },
  { id: "pixel", label: "도트체", family: "DotGothic16", weight: 400, seenIn: "옛날 게임·전광판", noOutline: true },
  { id: "spike", label: "뾰족체", family: "Reggae One", weight: 400, seenIn: "소년 만화·음악 포스터" },
];

/** 이 한자로 넘겨 볼 서체들 — 늘 나오는 것 + 깜짝 서체 하나. */
export function typefacesFor(kanji: string, random: () => number = Math.random): KanjiTypeface[] {
  const has = (t: KanjiTypeface) => !t.missing?.includes(kanji);
  const surprises = SURPRISE_TYPEFACES.filter(has);
  return [...KANJI_TYPEFACES.filter(has), surprises[Math.floor(random() * surprises.length)]];
}

export function typefaceCssUrl(kanji: string, faces: KanjiTypeface[]): string {
  const families = faces.map(
    (t) => `family=${t.family.replace(/ /g, "+")}${t.weight === 400 ? "" : `:wght@${t.weight}`}`
  );
  return `https://fonts.googleapis.com/css2?${families.join("&")}&text=${encodeURIComponent(kanji)}`;
}

/** Google Fonts CSS → 글꼴 이름별 파일 주소. gstatic이 아닌 주소는 버린다. */
export function parseFontUrls(css: string): Map<string, string> {
  const urls = new Map<string, string>();
  for (const [, body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const family = /font-family:\s*['"]?([^'";]+)['"]?/.exec(body)?.[1].trim();
    const url = /url\(['"]?(https:\/\/fonts\.gstatic\.com\/[^'")]+)['"]?\)/.exec(body)?.[1];
    if (family && url) urls.set(family, url);
  }
  return urls;
}

/** 서체 id → CSS font-family 이름. 못 받은 서체는 빠진다. */
export type LoadedTypefaces = Record<string, string>;

const ready = new Set<string>(); // font-family 이름이 열쇠 — 한 번 올린 조각은 다시 받지 않는다
const inFlight = new Map<string, Promise<LoadedTypefaces>>();

function faceName(kanji: string, t: KanjiTypeface): string {
  return `kanji-face-${t.id}-${kanji.codePointAt(0)!.toString(16)}`;
}

/** 그 글자를 서체마다 받아 올린다. 하나도 못 받으면 던진다. 못 받은 서체는 다음에 부르면 그것만 다시 받는다. */
export function loadKanjiTypefaces(kanji: string, faces: KanjiTypeface[]): Promise<LoadedTypefaces> {
  const key = `${kanji}:${faces.map((t) => t.id).join()}`;
  const running = inFlight.get(key);
  if (running) return running;
  const promise = fetchTypefaces(kanji, faces).finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

async function fetchTypefaces(kanji: string, faces: KanjiTypeface[]): Promise<LoadedTypefaces> {
  const needed = faces.filter((t) => !ready.has(faceName(kanji, t)));
  if (needed.length > 0) {
    try {
      const res = await fetch(typefaceCssUrl(kanji, needed));
      if (!res.ok) throw new Error(`Google Fonts ${res.status}`);
      const urls = parseFontUrls(await res.text());
      await Promise.all(
        needed.map(async (t) => {
          const url = urls.get(t.family);
          if (!url) return;
          const name = faceName(kanji, t);
          try {
            document.fonts.add(await new FontFace(name, `url(${url})`).load());
            ready.add(name);
          } catch {
            // 이 서체만 못 받았다 — 화면이 그 칸에 알린다.
          }
        })
      );
    } catch (error) {
      // 전에 받아 둔 서체가 있으면 그것만이라도 보여준다.
      if (needed.length === faces.length) throw error;
    }
  }
  const loaded: LoadedTypefaces = {};
  for (const t of faces) {
    const name = faceName(kanji, t);
    if (ready.has(name)) loaded[t.id] = name;
  }
  if (Object.keys(loaded).length === 0) throw new Error("서체를 하나도 받지 못했다");
  return loaded;
}
