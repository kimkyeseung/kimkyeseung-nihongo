// `vite build`가 끝난 뒤 검색엔진용 정적 페이지를 dist에 쓴다(kanjiPages.ts 주석 참고).
//   dist/kanji/<글자>/index.html   한자 2,135자 — 주소 `/kanji/水`
//   dist/kanji/jlpt-n5/index.html  급수별 목록 다섯 — 주소 `/kanji/jlpt-n5`
//   dist/sitemap.xml · dist/robots.txt
// Vercel은 파일이 rewrite보다 먼저라 이 파일들이 그대로 나가고, 없는 주소는 예전처럼 index.html로 간다.
//
// writeBundle에서 디스크에 직접 쓴다 — emitFile로 내면 Vite가 빌드 로그에 2천 줄을 찍는다.
// PWA 프리캐시에는 안 들어가야 한다(vite.config.ts의 globIgnores `kanji/**`).
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { SEO_LEVELS, kanjiPagePath, levelHubPath, levelHubSlug, type SeoKanji, type SeoLevel } from "../../src/lib/kanjiSeo.ts";
import {
  buildPageHtml,
  buildRobotsTxt,
  buildSitemap,
  kanjiPageHead,
  levelHubHead,
  pickExampleWords,
  renderKanjiArticle,
  renderLevelHub,
  type SeoRadical,
  type SeoWord,
} from "./kanjiPages.ts";

/** sitemap에 같이 싣는 앱 화면(JS로만 그려지지만 구글은 그려 본다). 디버그·시험 화면은 넣지 않는다. */
const SITEMAP_APP_PATHS = ["/", "/gojuon", "/dictionary", "/curriculum", "/level", "/about"];

type RawWord = {
  id: string;
  word: string;
  reading: string;
  jlptLevel: SeoLevel | null;
  common: boolean;
  meaning: string;
  koreanMeaning?: string[];
};
type Relation = { s?: string; p?: string; u?: string };
type Radical = { k?: string; u?: string };

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

function writeFile(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

export function kanjiSeoPages(): Plugin {
  let root = "";
  let outDir = "";
  let log: (msg: string) => void = console.log;
  return {
    name: "kanji-seo-pages",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
      log = (msg) => config.logger.info(msg);
    },
    writeBundle(options) {
      const dir = options.dir ?? outDir;
      const shell = fs.readFileSync(path.join(dir, "index.html"), "utf8");
      const data = path.join(root, "src", "data");

      const hun = readJson<Record<string, SeoKanji["koreanMeaning"]>>(path.join(data, "kanji-hun.json"));
      // 훈음은 kanji.json과 따로 둔 손 데이터 — 앱(kanji.ts)과 같은 방식으로 붙인다.
      const kanjiList = readJson<SeoKanji[]>(path.join(data, "kanji.json")).map((k) =>
        hun[k.kanji] ? { ...k, koreanMeaning: hun[k.kanji] } : k
      );
      const byChar = new Map(kanjiList.map((k) => [k.kanji, k]));
      const strokes = readJson<Record<string, string[]>>(path.join(data, "kanjivg.json"));
      const relations = readJson<Record<string, Relation>>(path.join(data, "kanji-relations.json"));
      const radicalData = readJson<Record<string, Radical>>(path.join(data, "kanji-radicals.json"));
      const dictionary = readJson<RawWord[]>(path.join(data, "dictionary.json")).map(
        (w): SeoWord => ({
          id: w.id,
          word: w.word,
          reading: w.reading,
          common: w.common,
          jlptLevel: w.jlptLevel,
          meaning: w.meaning,
          koreanMeaning: w.koreanMeaning,
        })
      );

      // 한자 → 그 한자가 든 단어 / 그 한자에 든 부수. 한자마다 전체를 훑지 않게 미리 묶는다.
      const wordsByChar = new Map<string, SeoWord[]>();
      for (const w of dictionary) {
        for (const ch of new Set(w.word)) {
          if (!byChar.has(ch)) continue;
          const list = wordsByChar.get(ch);
          if (list) list.push(w);
          else wordsByChar.set(ch, [w]);
        }
      }
      const radicalsByChar = new Map<string, SeoRadical[]>();
      for (const [char, r] of Object.entries(radicalData)) {
        for (const k of r.u ?? "") {
          const list = radicalsByChar.get(k) ?? [];
          list.push({ char, korean: r.k });
          radicalsByChar.set(k, list);
        }
      }
      const chars = (s: string | undefined) =>
        [...(s ?? "")].map((c) => byChar.get(c)).filter((k): k is SeoKanji => Boolean(k));

      const sitemapPaths = [...SITEMAP_APP_PATHS];
      for (const level of SEO_LEVELS) {
        const list = kanjiList.filter((k) => k.jlptLevel === level);
        writeFile(
          path.join(dir, "kanji", levelHubSlug(level), "index.html"),
          buildPageHtml(shell, levelHubHead(level, list), renderLevelHub(level, list))
        );
        sitemapPaths.push(levelHubPath(level));
        list.forEach((entry, i) => {
          const rel = relations[entry.kanji] ?? {};
          const input = {
            entry,
            strokes: strokes[entry.kanji],
            words: pickExampleWords(entry.kanji, wordsByChar.get(entry.kanji) ?? []),
            similar: chars(rel.s),
            parts: chars(rel.p),
            usedIn: chars(rel.u),
            radicals: radicalsByChar.get(entry.kanji) ?? [],
            prev: list[i - 1] ?? null,
            next: list[i + 1] ?? null,
            levelCount: list.length,
          };
          writeFile(
            path.join(dir, "kanji", entry.kanji, "index.html"),
            buildPageHtml(shell, kanjiPageHead(input), renderKanjiArticle(input))
          );
          sitemapPaths.push(kanjiPagePath(entry.kanji));
        });
      }
      writeFile(path.join(dir, "sitemap.xml"), buildSitemap(sitemapPaths));
      writeFile(path.join(dir, "robots.txt"), buildRobotsTxt());
      log(`[kanji-seo-pages] 한자 ${kanjiList.length}쪽 + 급수 목록 ${SEO_LEVELS.length}쪽 + sitemap.xml(${sitemapPaths.length}개 주소) + robots.txt`);
    },
  };
}
