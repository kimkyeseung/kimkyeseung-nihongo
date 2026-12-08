// 한자의 한국어 뜻(검색용)을 dictionary.json에서 뽑아 src/data/kanji-ko-meanings.json을 만든다.
//
// KANJIDIC2에는 한국어 "뜻"이 없다(한자음 korean_h뿐). 그래서 그 한자 한 글자로 된 단어(国 → くに)와
// 한자 하나 + 오쿠리가나로 된 단어(食べる)의 한국어 뜻풀이(위키낱말사전)를 그 한자의 뜻으로 쓴다.
// **검색에만 쓴다** — 단어의 뜻이지 한자의 훈(訓)이 아니라서 화면에 "이 한자의 뜻"으로 보여주지 않는다.
// 이 파일은 dictionary.json이 만들어진 뒤에 돌아야 한다(build-all.sh 순서).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "..", "src", "data");

const LEVEL_ORDER = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
// 뜻 대신 문법 설명·조어 설명이 적힌 줄(레벨 진단의 NOT_A_MEANING과 같은 종류).
const NOT_A_MEANING =
  /어간의 하나|어소의 하나|음독의 하나|접두사의 하나|접미사의 하나|다음 단어를 만듦|의 준말|의 약자|약어|번째 문자|부록|상용한자|한자|나타내는 말|일컫는 말/;
const MAX_TOKEN = 8;
const MEANINGS_PER_WORD = 2;
const TOKENS_PER_KANJI = 6;

const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf-8"));
const dictionary = read("dictionary.json");
const kanji = read("kanji.json");
const known = new Set(kanji.map((k) => k.kanji));

const wordsByKanji = new Map();
for (const w of dictionary) {
  if (!w.koreanMeaning?.length) continue;
  const m = w.word.match(/^(\p{Script=Han})\p{Script=Hiragana}*$/u);
  if (!m || !known.has(m[1])) continue;
  if (!wordsByKanji.has(m[1])) wordsByKanji.set(m[1], []);
  wordsByKanji.get(m[1]).push(w);
}

// 흔한 단어 → 낮은 급수 → 짧은 표기(한 글자 명사) 순. 行う보다 行く, 高(정도)보다 高い가 먼저 온다.
const rank = (w) => [w.common ? 0 : 1, w.jlptLevel ? LEVEL_ORDER[w.jlptLevel] : 9, w.word.length];
function compare(a, b) {
  const ra = rank(a), rb = rank(b);
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
  return 0;
}

const out = {};
for (const k of kanji) {
  const words = (wordsByKanji.get(k.kanji) ?? []).sort(compare);
  const tokens = [];
  for (const w of words) {
    const meanings = w.koreanMeaning.filter((m) => !NOT_A_MEANING.test(m)).slice(0, MEANINGS_PER_WORD);
    for (const meaning of meanings) {
      for (const raw of meaning.split(/[,;]/)) {
        const t = raw.trim().replace(/^\([^)]*\)\s*/, "").trim();
        if (!t || t.length > MAX_TOKEN || /[()~〜.]/.test(t)) continue;
        if (!tokens.includes(t)) tokens.push(t);
      }
    }
  }
  if (tokens.length) out[k.kanji] = tokens.slice(0, TOKENS_PER_KANJI);
}

fs.writeFileSync(path.join(DATA_DIR, "kanji-ko-meanings.json"), JSON.stringify(out));
console.log(`kanji-ko-meanings.json: ${Object.keys(out).length} / ${kanji.length}자`);
