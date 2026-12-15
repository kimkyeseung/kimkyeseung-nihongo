// 검색엔진용 한자 페이지를 빌드 때 HTML 글자로 찍는다 — 순수 함수만(파일은 plugin.ts가 쓴다).
//
// 왜 필요한가: 이 앱은 JS로만 그리는 SPA라 `/kanji?k=水`의 내용이 HTML에 없다. 구글은 JS를 돌려 보기도 하지만
// 늦고 들쭉날쭉하고, 네이버 등은 거의 안 돌린다. 그래서 한자마다 `/kanji/水`에 **내용이 든 HTML**을 둔다.
// 그 HTML은 빌드된 index.html(앱 셸) 그대로에 제목·설명·canonical을 바꾸고 `#root` 안에 본문을 넣은 것이라,
// 사람은 잠깐 이 본문을 보다가 앱이 뜨면 같은 한자가 열린 한자 페이지로 이어진다(router의 `kanji/:slug`).
// React는 `createRoot().render()`가 `#root`의 기존 내용을 지우고 그린다 — hydrate가 아니므로 모양이 달라도 된다.
//
// 데이터는 전부 정적 JSON(KANJIDIC2·KanjiVG·사전·훈음) 그대로다 — LLM으로 만든 글이 없다.
import {
  SITE_NAME,
  SITE_ORIGIN,
  SEO_LEVELS,
  hunText,
  kanjiPageDescription,
  kanjiPagePath,
  kanjiPageTitle,
  levelHubDescription,
  levelHubPath,
  levelHubTitle,
  plainKunyomi,
  type SeoKanji,
  type SeoLevel,
} from "../../src/lib/kanjiSeo.ts";

export type SeoWord = {
  id: string;
  word: string;
  reading: string;
  common: boolean;
  jlptLevel: SeoLevel | null;
  meaning: string;
  koreanMeaning?: string[];
};

export type SeoRadical = { char: string; korean?: string };

export type KanjiPageInput = {
  entry: SeoKanji;
  /** KanjiVG 획 경로(획순대로). 없는 글자도 있다. */
  strokes: readonly string[] | undefined;
  words: readonly SeoWord[];
  similar: readonly SeoKanji[];
  parts: readonly SeoKanji[];
  usedIn: readonly SeoKanji[];
  radicals: readonly SeoRadical[];
  /** 같은 급수 안의 앞뒤 글자(앱의 옆 글자 넘기기와 같은 순서). */
  prev: SeoKanji | null;
  next: SeoKanji | null;
  levelCount: number;
};

export type PageHead = {
  title: string;
  description: string;
  /** 사이트 안 경로(`/kanji/%E6%B0%B4`) — canonical·og:url은 SITE_ORIGIN을 붙여 만든다. */
  path: string;
  jsonLd: unknown;
};

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** `<script type="application/ld+json">` 안에 넣을 JSON — `</script>`로 블록을 빠져나가지 못하게 `<`를 이스케이프. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** 한글 낱자에 받침이 있나 — 조사(은/는)를 고른다. 한글이 아니면 null. */
function hasBatchim(syllable: string | undefined): boolean | null {
  if (!syllable) return null;
  const code = syllable.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  return code % 28 !== 0;
}

/** "「水」(물 수)는" — 훈음 끝 글자(음)로 조사를 고른다. 모르면 "은(는)". */
function topicPhrase(entry: SeoKanji): string {
  const hun = hunText(entry, 1);
  const batchim = hasBatchim(hun.at(-1));
  const particle = batchim === null ? "은(는)" : batchim ? "은" : "는";
  return hun ? `「${entry.kanji}」(${escapeHtml(hun)})${particle}` : `「${entry.kanji}」${particle}`;
}

/**
 * 활용 단어 고르기 — 흔한 단어 → 낮은 급수 → 짧은 단어. 앱의 한자 상세(`findWordsContainingKanji`: 흔한 단어 먼저)와
 * 같은 방향이고, 정적 페이지라 개수만 넉넉하다.
 */
export function pickExampleWords(kanji: string, dictionary: readonly SeoWord[], limit = 8): SeoWord[] {
  const order = (level: SeoLevel | null) => (level ? SEO_LEVELS.indexOf(level) : SEO_LEVELS.length);
  return dictionary
    .filter((w) => w.word.includes(kanji))
    .sort(
      (a, b) =>
        Number(b.common) - Number(a.common) ||
        order(a.jlptLevel) - order(b.jlptLevel) ||
        a.word.length - b.word.length
    )
    .slice(0, limit);
}

/** 목록 한 줄에 보일 뜻 — 한국어가 있으면 한국어(앱의 displayMeaning과 같다). */
export function wordMeaning(word: SeoWord, maxTokens = 3): string {
  if (word.koreanMeaning?.length) return word.koreanMeaning.join(", ").split(/,\s*/).slice(0, maxTokens).join(", ");
  return word.meaning.split(/;\s*/).slice(0, 2).join("; ");
}

/**
 * 획순 칸들 — 획마다 한 칸, 지난 획은 진하게·지금 획은 강조색·남은 획은 옅게. 경로는 한 번만 적고(`<defs>`)
 * 칸마다 `<use>`로 가리킨다. "1~i획" 묶음(`c{i}`)도 앞 묶음 + i획으로 쌓아 두어 칸마다 `<use>`가 셋뿐이다 —
 * 칸마다 획을 하나씩 가리키면 획 수의 제곱만큼 커져 2천 쪽이 43MB였다. 색은 바깥 `<use>`에 단 클래스가
 * 그림자 트리로 상속된다(그래서 `<defs>` 안의 path·use에는 stroke·fill을 적지 않는다).
 */
export function renderStrokeStrip(kanji: string, strokes: readonly string[]): string {
  if (strokes.length === 0) return "";
  const n = strokes.length;
  const paths = strokes.map((d, i) => `<path id="seo-s${i + 1}" d="${escapeHtml(d)}"/>`).join("");
  const upTo = strokes
    .map((_, i) => `<g id="seo-c${i + 1}">${i > 0 ? `<use href="#seo-c${i}"/>` : ""}<use href="#seo-s${i + 1}"/></g>`)
    .join("");
  const defs = `<svg class="seo-defs" width="0" height="0" aria-hidden="true"><defs>${paths}${upTo}</defs></svg>`;
  const frames = strokes
    .map((_, step) => {
      const uses = `<use href="#seo-c${n}" class="seo-todo"/>${
        step > 0 ? `<use href="#seo-c${step}" class="seo-done"/>` : ""
      }<use href="#seo-s${step + 1}" class="seo-now"/>`;
      return `<li><svg viewBox="0 0 109 109" aria-hidden="true">${uses}</svg><span>${step + 1}</span></li>`;
    })
    .join("");
  return `${defs}<ol class="seo-strokes" role="img" aria-label="${escapeHtml(`${kanji} 획순 ${strokes.length}획`)}">${frames}</ol>`;
}

function kanjiLink(entry: SeoKanji): string {
  const hun = hunText(entry, 1);
  return `<a href="${kanjiPagePath(entry.kanji)}"><span lang="ja">${entry.kanji}</span>${hun ? ` <small>${escapeHtml(hun)}</small>` : ""}</a>`;
}

function chipSection(title: string, list: readonly SeoKanji[]): string {
  if (list.length === 0) return "";
  return `<h3>${title}</h3><ul class="seo-chips">${list.map((k) => `<li>${kanjiLink(k)}</li>`).join("")}</ul>`;
}

function readingList(readings: readonly string[]): string {
  return readings.length ? `<span lang="ja">${escapeHtml(readings.join("、"))}</span>` : "-";
}

function breadcrumbs(items: readonly { name: string; path: string }[]): string {
  return `<nav class="seo-crumbs" aria-label="위치">${items
    .map((item, i) =>
      i === items.length - 1 ? `<span>${escapeHtml(item.name)}</span>` : `<a href="${item.path}">${escapeHtml(item.name)}</a>`
    )
    .join(" › ")}</nav>`;
}

function breadcrumbJsonLd(items: readonly { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: SITE_ORIGIN + item.path,
    })),
  };
}

const ATTRIBUTION = `<footer class="seo-foot">한자 읽기·뜻·획수: KANJIDIC2(EDRDG, CC BY-SA 4.0) · 획순: KanjiVG(CC BY-SA 3.0) · 단어: JMdict(EDRDG, CC BY-SA 4.0)·한국어 위키낱말사전(CC BY-SA) · 훈음: 직접 정리한 자료. 자세한 출처는 <a href="/about">정보 페이지</a>에 있어요.</footer>`;

export function kanjiPageHead(input: KanjiPageInput): PageHead {
  const { entry } = input;
  const path = kanjiPagePath(entry.kanji);
  const crumbs = [
    { name: SITE_NAME, path: "/" },
    { name: `JLPT ${entry.jlptLevel} 한자`, path: levelHubPath(entry.jlptLevel) },
    { name: entry.kanji, path },
  ];
  const summaries = input.words.map((w) => ({ word: w.word, reading: w.reading, meaning: wordMeaning(w, 1) }));
  const description = kanjiPageDescription(entry, summaries);
  return {
    title: kanjiPageTitle(entry),
    description,
    path,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "DefinedTerm",
        name: entry.kanji,
        alternateName: [hunText(entry), ...entry.onyomi, ...entry.kunyomi].filter(Boolean),
        description,
        url: SITE_ORIGIN + path,
        inDefinedTermSet: {
          "@type": "DefinedTermSet",
          name: `JLPT ${entry.jlptLevel} 한자`,
          url: SITE_ORIGIN + levelHubPath(entry.jlptLevel),
        },
      },
      breadcrumbJsonLd(crumbs),
    ],
  };
}

/** `#root` 안에 들어갈 본문. 앱이 뜨면 통째로 사라진다. */
export function renderKanjiArticle(input: KanjiPageInput): string {
  const { entry } = input;
  const hun = hunText(entry, Infinity);
  const path = kanjiPagePath(entry.kanji);
  const facts = [
    `JLPT ${entry.jlptLevel}`,
    entry.strokeCount ? `${entry.strokeCount}획` : "",
    entry.frequency ? `사용 빈도 ${entry.frequency}위` : "",
  ].filter(Boolean);
  const readingParts = [
    entry.onyomi.length ? `음독은 <span lang="ja">${escapeHtml(entry.onyomi.join("・"))}</span>` : "",
    // 문장 속이라 `まな.ぶ`는 `まな(ぶ)`로, 접사 하이픈은 떼고(아래 표는 앱처럼 원래 표기 그대로).
    entry.kunyomi.length
      ? `훈독은 <span lang="ja">${escapeHtml([...new Set(entry.kunyomi.map(plainKunyomi))].join("・"))}</span>`
      : "",
  ].filter(Boolean);
  const intro = `${topicPhrase(entry)} JLPT ${entry.jlptLevel} 한자예요.${readingParts.length ? ` ${readingParts.join(", ")}.` : ""}`;

  const words = input.words.length
    ? `<h2>「${entry.kanji}」 활용 단어</h2><ul class="seo-words">${input.words
        .map(
          (w) =>
            `<li><a href="/word/${encodeURIComponent(w.id)}"><span lang="ja">${escapeHtml(w.word)}</span></a> <span lang="ja" class="seo-sub">${escapeHtml(w.reading)}</span> <span>${escapeHtml(wordMeaning(w))}</span></li>`
        )
        .join("")}</ul>`
    : "";

  const strokes = input.strokes?.length
    ? `<h2>「${entry.kanji}」 획순 (${input.strokes.length}획)</h2>${renderStrokeStrip(entry.kanji, input.strokes)}`
    : "";

  const radicals = input.radicals.length
    ? `<h3>부수</h3><ul class="seo-chips">${input.radicals
        .map((r) => `<li><span lang="ja">${escapeHtml(r.char)}</span>${r.korean ? ` <small>${escapeHtml(r.korean)}</small>` : ""}</li>`)
        .join("")}</ul>`
    : "";
  const relations = [
    chipSection("비슷하게 생긴 한자", input.similar),
    chipSection("들어 있는 한자", input.parts),
    radicals,
    chipSection("이 한자가 들어간 한자", input.usedIn),
  ].join("");

  const nav = `<nav class="seo-nav" aria-label="같은 급수의 앞뒤 한자">${
    input.prev ? `<a href="${kanjiPagePath(input.prev.kanji)}">← <span lang="ja">${input.prev.kanji}</span> ${escapeHtml(hunText(input.prev, 1))}</a>` : "<span></span>"
  }<a href="${levelHubPath(entry.jlptLevel)}">JLPT ${entry.jlptLevel} 한자 ${input.levelCount}자</a>${
    input.next ? `<a href="${kanjiPagePath(input.next.kanji)}"><span lang="ja">${input.next.kanji}</span> ${escapeHtml(hunText(input.next, 1))} →</a>` : "<span></span>"
  }</nav>`;

  return `<article class="seo">${breadcrumbs([
    { name: SITE_NAME, path: "/" },
    { name: `JLPT ${entry.jlptLevel} 한자`, path: levelHubPath(entry.jlptLevel) },
    { name: entry.kanji, path },
  ])}<header class="seo-head"><p class="seo-glyph" lang="ja">${entry.kanji}</p><div><h1><span lang="ja">${entry.kanji}</span>${
    hun ? ` ${escapeHtml(hun)}` : ""
  }</h1><p class="seo-sub">${escapeHtml(facts.join(" · "))}</p></div></header><p>${intro}</p><dl>${
    hun ? `<dt>훈음</dt><dd>${escapeHtml(hun)}</dd>` : ""
  }${entry.koreanMeaning?.ja ? `<dt>일본어에서는 주로</dt><dd>${escapeHtml(entry.koreanMeaning.ja)}</dd>` : ""}<dt>음독</dt><dd>${readingList(
    entry.onyomi
  )}</dd><dt>훈독</dt><dd>${readingList(entry.kunyomi)}</dd>${
    entry.koreanReading.length ? `<dt>한국 한자음</dt><dd>${escapeHtml(entry.koreanReading.join(", "))}</dd>` : ""
  }${entry.meaning.length ? `<dt>영어 뜻</dt><dd>${escapeHtml(entry.meaning.join(", "))}</dd>` : ""}</dl>${strokes}${words}${
    relations ? `<h2>관련 한자</h2>${relations}` : ""
  }${nav}${ATTRIBUTION}</article>`;
}

export function levelHubHead(level: SeoLevel, list: readonly SeoKanji[]): PageHead {
  const path = levelHubPath(level);
  const crumbs = [
    { name: SITE_NAME, path: "/" },
    { name: `JLPT ${level} 한자`, path },
  ];
  return {
    title: levelHubTitle(level, list.length),
    description: levelHubDescription(level, list.length, list),
    path,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "DefinedTermSet",
        name: `JLPT ${level} 한자`,
        url: SITE_ORIGIN + path,
        // 글자 목록(hasDefinedTerm)은 일부러 안 싣는다 — N1이면 1,135개 주소라 이것만 100KB였다. 본문의 링크로 충분하다.
      },
      breadcrumbJsonLd(crumbs),
    ],
  };
}

export function renderLevelHub(level: SeoLevel, list: readonly SeoKanji[]): string {
  const others = SEO_LEVELS.filter((l) => l !== level)
    .map((l) => `<li><a href="${levelHubPath(l)}">JLPT ${l} 한자</a></li>`)
    .join("");
  const items = list
    .map((k) => {
      // 칸이 좁아 대표 읽기만 — 음독 둘, 훈독 하나(문장용 표기 `ひと(つ)`).
      const readings = [...new Set([...k.onyomi.slice(0, 2), ...k.kunyomi.slice(0, 1).map(plainKunyomi)])];
      return `<li><a href="${kanjiPagePath(k.kanji)}"><span class="seo-hub-k" lang="ja">${k.kanji}</span><span>${escapeHtml(
        hunText(k, 1)
      )}</span><small lang="ja">${escapeHtml(readings.join("・"))}</small></a></li>`;
    })
    .join("");
  return `<article class="seo">${breadcrumbs([
    { name: SITE_NAME, path: "/" },
    { name: `JLPT ${level} 한자`, path: levelHubPath(level) },
  ])}<h1>JLPT ${level} 한자 ${list.length}자</h1><p>JLPT ${level} 한자 전체 목록이에요. 한자를 누르면 한국어 훈음, 음독·훈독, 획순, 활용 단어를 볼 수 있어요.</p><ul class="seo-grid">${items}</ul><h2>다른 급수</h2><ul class="seo-chips">${others}</ul>${ATTRIBUTION}</article>`;
}

/**
 * 본문 모양. Tailwind 클래스를 쓰지 않는다 — 이 파일의 클래스가 Tailwind 스캔에 잡힌다는 보장이 없고,
 * 빠지면 조용히 맨 글자로 나온다. 색은 앱의 CSS 변수를 읽어 다크 모드·강조색을 따라간다(없을 때의 값도 적었다).
 */
export const SEO_CSS = `.seo{box-sizing:border-box;max-width:46rem;margin:0 auto;padding:1rem 1rem 4rem;font-family:var(--font-sans,system-ui,sans-serif);color:var(--color-gray-800,#1f2937);line-height:1.65;word-break:keep-all}
.seo [lang=ja]{font-family:var(--font-ja,system-ui,sans-serif)}
.seo a{color:var(--color-info,#1cb0f6);text-decoration:none}
.seo a:hover{text-decoration:underline}
.seo h1{font-size:1.6rem;margin:0}
.seo h2{font-size:1.15rem;margin:2rem 0 .6rem}
.seo h3{font-size:.95rem;margin:1rem 0 .4rem;color:var(--color-gray-500,#6b7280)}
.seo ul,.seo ol{list-style:none;margin:0;padding:0}
.seo dl{display:grid;grid-template-columns:max-content 1fr;gap:.35rem 1rem;margin:1rem 0 0}
.seo dt{color:var(--color-gray-500,#6b7280)}
.seo dd{margin:0}
.seo-crumbs{font-size:.85rem;color:var(--color-gray-500,#6b7280)}
.seo-head{display:flex;align-items:center;gap:1rem;margin:1rem 0}
.seo-glyph{margin:0;font-size:5rem;line-height:1;padding:.8rem 1rem;border-radius:1.25rem;border:2px solid var(--color-gray-200,#e5e7eb);background:var(--color-white,#fff)}
.seo-sub{color:var(--color-gray-500,#6b7280);font-size:.9rem;margin:.2rem 0 0}
.seo-defs{position:absolute;width:0;height:0;overflow:hidden}
.seo-strokes{display:flex;flex-wrap:wrap;gap:.4rem}
.seo-strokes li{position:relative}
.seo-strokes svg{display:block;width:3.6rem;height:3.6rem;border:1px solid var(--color-gray-200,#e5e7eb);border-radius:.6rem;background:var(--color-white,#fff)}
.seo-strokes span{position:absolute;top:.1rem;left:.3rem;font-size:.65rem;color:var(--color-gray-400,#9ca3af)}
.seo-strokes use{fill:none;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.seo-done{stroke:var(--color-gray-700,#374151)}
.seo-now{stroke:var(--color-primary,#58cc02)}
.seo-todo{stroke:var(--color-gray-200,#e5e7eb)}
.seo-words li{padding:.35rem 0;border-bottom:1px solid var(--color-gray-100,#f3f4f6)}
.seo-words a{font-size:1.1rem;margin-right:.3rem}
.seo-chips{display:flex;flex-wrap:wrap;gap:.4rem}
.seo-chips li{border:1px solid var(--color-gray-200,#e5e7eb);border-radius:999px;padding:.15rem .7rem}
.seo-chips small,.seo-grid small{color:var(--color-gray-500,#6b7280)}
.seo-nav{display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;margin-top:2.5rem}
.seo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(6.5rem,1fr));gap:.5rem;margin-top:1rem}
.seo-grid a{display:flex;flex-direction:column;align-items:center;padding:.6rem .3rem;border:1px solid var(--color-gray-200,#e5e7eb);border-radius:.8rem;color:inherit;text-align:center}
.seo-hub-k{font-size:2rem;line-height:1.2}
.seo-foot{margin-top:3rem;font-size:.75rem;color:var(--color-gray-400,#9ca3af)}`;

/** 정규식이 셸에 **꼭 한 번** 있어야 한다 — 못 찾으면 제목·본문이 빠진 페이지 2천 개가 조용히 나간다. */
function replaceOnce(html: string, pattern: RegExp, replacement: string, label: string): string {
  const all = html.match(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`));
  if (!all || all.length !== 1) {
    throw new Error(`[kanji-pages] index.html에서 ${label}을(를) 한 번만 찾아야 하는데 ${all?.length ?? 0}번 찾았다`);
  }
  return html.replace(pattern, () => replacement);
}

/**
 * 빌드된 index.html(앱 셸)을 한 페이지로 — 제목·설명·og를 바꾸고 canonical·JSON-LD·본문 CSS를 붙인 뒤
 * `#root`에 본문을 넣는다. index.html에 canonical을 두지 않는 이유: 그 파일은 모든 SPA 주소에 나가므로
 * 거기 canonical이 있으면 구글이 모든 페이지를 대문의 사본으로 본다.
 */
export function buildPageHtml(shell: string, head: PageHead, body: string): string {
  const url = SITE_ORIGIN + head.path;
  const title = escapeHtml(head.title);
  const description = escapeHtml(head.description);
  let html = shell;
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`, "<title>");
  html = replaceOnce(html, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${description}" />`, "meta description");
  html = replaceOnce(html, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${title}" />`, "og:title");
  html = replaceOnce(
    html,
    /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${description}" />`,
    "og:description"
  );
  html = replaceOnce(
    html,
    /<\/head>/,
    `<link rel="canonical" href="${escapeHtml(url)}" />\n<meta property="og:url" content="${escapeHtml(url)}" />\n<script type="application/ld+json">${jsonForScript(
      head.jsonLd
    )}</script>\n<style>${SEO_CSS}</style>\n</head>`,
    "</head>"
  );
  html = replaceOnce(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`, `<div id="root"></div>`);
  return html;
}

/** sitemap.xml — 주소는 전부 절대 주소, 글자는 인코딩된 채로(ASCII). lastmod는 일부러 안 적는다(매 빌드 날짜면 구글이 믿지 않게 된다). */
export function buildSitemap(paths: readonly string[]): string {
  const urls = paths.map((p) => `<url><loc>${escapeHtml(SITE_ORIGIN + p)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function buildRobotsTxt(): string {
  return `User-agent: *\nAllow: /\nDisallow: /lab/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}
