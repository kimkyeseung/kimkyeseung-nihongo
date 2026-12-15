// 검색엔진용 한자 페이지(`/kanji/水`, 급수 목록 `/kanji/jlpt-n5`)의 주소·제목·설명.
// 빌드 때 정적 HTML을 찍는 쪽(scripts/seo)과 앱의 탭 제목(KanjiPage)이 **같은 글**을 써야 해서 여기 둔다 —
// 둘이 어긋나면 구글이 정적 HTML과 JS로 그린 화면을 서로 다른 페이지로 본다.
//
// **이 파일에는 import를 두지 말 것.** vite.config.ts(tsconfig.node.json — nodenext)도 이 파일을 읽는데,
// 그쪽에서는 확장자 없는 상대 import가 타입 오류다. 타입도 그래서 KanjiEntry를 가져오지 않고 같은 모양을 적었다.

/** 운영 주소. canonical·sitemap·og:url은 절대 주소여야 한다(vercel.app 주소는 이리로 넘어온다). */
export const SITE_ORIGIN = "https://nihongo.kimkyeseung.com";
export const SITE_NAME = "김계승 일본어";

export type SeoLevel = "N5" | "N4" | "N3" | "N2" | "N1";
export const SEO_LEVELS: readonly SeoLevel[] = ["N5", "N4", "N3", "N2", "N1"];

/** KanjiEntry(src/types/kanji.ts)와 같은 모양 — 위 주석 때문에 import하지 않는다. */
export type SeoKanji = {
  kanji: string;
  jlptLevel: SeoLevel;
  strokeCount: number | null;
  frequency: number | null;
  onyomi: string[];
  kunyomi: string[];
  koreanReading: string[];
  meaning: string[];
  koreanMeaning?: { hun: [string, string][]; ja?: string };
};

/** 한자 한 글자의 주소. 글자는 인코딩한다 — sitemap의 `<loc>`은 ASCII여야 한다. */
export function kanjiPagePath(kanji: string): string {
  return `/kanji/${encodeURIComponent(kanji)}`;
}

/** 급수 목록 주소의 마지막 칸(`jlpt-n5`). 한자 한 글자와 같은 자리(`/kanji/:slug`)라 글자와 겹치지 않는 모양이다. */
export function levelHubSlug(level: SeoLevel): string {
  return `jlpt-${level.toLowerCase()}`;
}

export function levelHubPath(level: SeoLevel): string {
  return `/kanji/${levelHubSlug(level)}`;
}

/** `/kanji/:slug`의 slug가 급수 목록이면 그 급수, 아니면 null(한자 한 글자로 읽는다). */
export function levelFromHubSlug(slug: string): SeoLevel | null {
  const match = /^jlpt-n([1-5])$/i.exec(slug);
  return match ? (`N${match[1]}` as SeoLevel) : null;
}

/** "물 수", 훈음이 여럿이면 "다닐 행, 항렬 항"(둘까지). 훈음이 없으면 한국 한자음, 그것도 없으면 "". */
export function hunText(entry: SeoKanji, max = 2): string {
  const hun = entry.koreanMeaning?.hun ?? [];
  if (hun.length > 0) {
    return hun
      .slice(0, max)
      .map(([meaning, sound]) => `${meaning} ${sound}`)
      .join(", ");
  }
  return entry.koreanReading.join(", ");
}

/**
 * 훈독을 글로 읽기 좋게 — KANJIDIC2의 `た.べる`는 `た(べる)`로, 접사 표시 `-び`·`あ-`의 하이픈은 뗀다.
 * 화면의 훈독 칸은 원래 표기 그대로 두고(앱과 같게), 제목·설명처럼 문장 속에 넣을 때만 쓴다.
 */
export function plainKunyomi(reading: string): string {
  const bare = reading.replace(/^-|-$/g, "");
  const dot = bare.indexOf(".");
  return dot < 0 ? bare : `${bare.slice(0, dot)}(${bare.slice(dot + 1)})`;
}

/** 중복을 빼고 앞에서 n개(접사 표시만 다른 `ひ`·`-び`가 둘 다 들어가지 않게). */
function firstReadings(readings: string[], n: number, normalize: (r: string) => string = (r) => r): string[] {
  const out: string[] = [];
  for (const raw of readings) {
    const r = normalize(raw);
    if (r && !out.includes(r)) out.push(r);
    if (out.length >= n) break;
  }
  return out;
}

/**
 * 탭·검색 결과 제목. 한국에서 한자를 찾는 말(「水 한자」「물 수 한자」「水 훈독」「水 획순」)이 다 들어가도록
 * 글자·훈음·"한자"·음독·훈독·획순을 앞쪽에 둔다 — 구글은 긴 제목의 뒤를 자른다.
 */
export function kanjiPageTitle(entry: SeoKanji): string {
  const hun = hunText(entry);
  return `${entry.kanji}${hun ? `(${hun})` : ""} — 일본어 한자 음독·훈독·획순 | JLPT ${entry.jlptLevel}`;
}

/** 예문으로 실을 단어 하나 — 설명 글에 첫 한두 개가 들어간다. */
export type SeoWordSummary = { word: string; reading: string; meaning: string };

/** 검색 결과에 보이는 설명(meta description). 160자 안팎에서 잘린다 — 읽기를 앞에 둔다. */
export function kanjiPageDescription(entry: SeoKanji, words: readonly SeoWordSummary[] = []): string {
  const hun = hunText(entry);
  const on = firstReadings(entry.onyomi, 3);
  const kun = firstReadings(entry.kunyomi, 3, plainKunyomi);
  const readings = [on.length ? `음독 ${on.join("·")}` : "", kun.length ? `훈독 ${kun.join("·")}` : ""]
    .filter(Boolean)
    .join(", ");
  const facts = [`JLPT ${entry.jlptLevel}`, entry.strokeCount ? `${entry.strokeCount}획` : ""].filter(Boolean).join(" · ");
  const example = words
    .slice(0, 2)
    .map((w) => `${w.word}(${w.reading}${w.meaning ? ` · ${w.meaning}` : ""})`)
    .join(", ");
  return [
    `${entry.kanji}${hun ? `(${hun})` : ""}의 일본어 읽기${readings ? ` — ${readings}` : ""}.`,
    entry.meaning.length ? `뜻: ${entry.meaning.slice(0, 3).join(", ")}.` : "",
    `${facts}.`,
    example ? `${example} 등 활용 단어와 획순을 한국어로 정리했어요.` : "획순과 활용 단어를 한국어로 정리했어요.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 급수 목록 페이지(와 그 급수를 보고 있는 한자 페이지 탭)의 제목. */
export function levelHubTitle(level: SeoLevel, count: number): string {
  return `JLPT ${level} 한자 ${count}자 목록 — 훈음·음독·훈독·획순 | ${SITE_NAME}`;
}

export function levelHubDescription(level: SeoLevel, count: number, sample: readonly SeoKanji[] = []): string {
  const examples = sample
    .slice(0, 3)
    .map((k) => `${k.kanji}(${hunText(k, 1)})`)
    .join(", ");
  return `JLPT ${level} 한자 ${count}자 전체 목록${examples ? ` — ${examples} …` : ""}. 한자마다 한국어 훈음과 음독·훈독, 획순, 활용 단어를 볼 수 있어요.`;
}
