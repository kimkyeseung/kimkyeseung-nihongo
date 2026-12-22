// KanjiVG의 부품 구조(kvg:element)와 획 모양으로 "비슷하게 생긴 한자"와 "부품 관계(포함된 한자 /
// 이 한자가 들어간 한자)"를 미리 계산해 src/data/kanji-relations.json을 만든다.
// 한자 모양은 사전적 사실이라 LLM에게 묻지 않는다 — 전부 KanjiVG 데이터에서 계산한다.
//
// 출력 모양: { "同": { "s": "向周…", "p": "…", "u": "…" } }
//   s = 비슷하게 생긴 한자, p = 이 한자에 들어 있는 한자(부품), u = 이 한자가 들어간 한자.
//   한자 한 글자씩 이어 붙인 문자열이다(배열보다 작다). 빈 칸은 키를 뺀다.
//
// 입력:
//   src/data/kanji.json, src/data/kanjivg.json (build-kanji.mjs / build-kanjivg.mjs로 먼저 생성)
//   scripts/data/.cache/kanjivg.xml           (출처: KanjiVG, CC BY-SA 3.0, download.sh로 준비)
//
// 비슷함의 판단(기준값은 사람이 고른 쌍 — 同/向, 未/末, 待/持, 大/太, 土/士 — 을 보며 정했다):
//   1) 부품 겹침: 두 한자가 같이 가진 부품(2획 이상)이 각 한자 획의 몇 %를 덮는가(작은 쪽).
//      0.5 이상이면 후보. 같은 부수 하나만 겹치는 경우(仕/任)는 이 기준에 못 미친다.
//      단, 두 한자 모두 같은 변(left)·머리(top) 자리에 둔 부품은 세지 않는다 — 読/調는 言을
//      같이 가졌을 뿐 닮지 않았다.
//   2) 모양 겹침: 획을 24×24 칸에 찍어 겹친 비율(IoU). 부품이 없는 단순한 글자(土/士, 王/玉)는
//      부품으로 비교할 수 없어서, 둘 다 5획 이하·획수 1 이내·IoU 0.6 이상이면 후보로 둔다
//      (획이 많은 글자는 칸이 빽빽해 아무끼리나 IoU가 높다).
//   3) 자리를 맞바꾼 쌍(味/和 — 口+未 / 禾+口, 柱/珠, 抹/材, 昆/皆): 1)은 변 자리·다른 자리의 부품을 세지
//      않아서 이런 쌍이 통째로 빠졌다(사용자 보고). 같은 부품이 반대쪽(왼↔오, 위↔아래)으로 옮겨 간 것만 세고,
//      **양쪽 자리 모두에서** 옮겨 갔으며 옮긴 부품이 양쪽 획의 75% 이상, 획수 차이 1 이하일 때만 후보로 둔다.
//      70%로 내리면 埋/時·殊/移처럼 안 닮은 쌍이 들어온다.
//      모양은 한쪽을 뒤집어(좌우 또는 위아래) 겹친 IoU다 — 그대로 겹치면 자리가 바뀐 만큼 낮게 나온다.
//   4) 한쪽 부품만 자리를 옮긴 쌍(部/陪 — 咅+⻏ / ⻖+咅, 勘/堪, 期/棋, 救/球, 彩/採 — 소리 부분은 같고 부수 자리만
//      다르다. 사용자 요청): 두 글자 모두 뿌리 바로 밑에 통째로 둔 같은 부품이 반대쪽에 놓였고, 그 부품이 **어느
//      쪽에서도 부수(kvg:radical)가 아닐 때만**이다. 부수 조건이 없으면 信/計(言)·軒/陣(車)·配/酒(酉)처럼 부수를
//      옮겼을 뿐인 쌍이 줄줄이 들어온다. 그 부품이 양쪽 획의 60% 이상, 획수 차이 1 이하. 55%로 내리면 童/黒·勧/維가
//      들어온다. 모양은 그대로 겹친 것과 뒤집어 겹친 것 중 큰 쪽이다(부품 하나만 옮겨서 어느 쪽도 잘 맞지 않는다).
//   5) 직접 지정한 쌍(EXTRA_SIMILAR): 別/列처럼 윤곽은 닮았지만 부품이 거의 안 겹쳐(刂 2획, 0.29) 위 규칙으로 못 잡는
//      쌍. 기준을 내리면 안 닮은 쌍이 수백 개 들어와서 손으로 적는다(사용자 결정). 목록 맨 앞에 온다.
//   점수 = 0.5 × 부품 겹침 + 0.5 × IoU. 획수 차이는 3 이하만, 많아야 6개.
//   한쪽이 다른 쪽을 통째로 품은 쌍은 획수 차이가 1 이하일 때만 비슷한 한자로 친다(大/太는
//   비슷하지만 口/古는 "들어간 한자"가 맞다).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, ".cache");
const OUT_DIR = path.join(__dirname, "..", "..", "src", "data");

// 따라 쓰기 채점과 같은 경로 샘플링을 쓴다(Node 24는 .ts를 그대로 import한다).
const { samplePath } = await import(
  pathToFileURL(path.join(__dirname, "..", "..", "src", "lib", "kanjiWriting.ts")).href
);

const GRID = 24;
const MAX_SIMILAR = 6;
const MAX_USED_IN = 12;
const MAX_PARTS = 6;
const COMPONENT_MIN = 0.5;
const SHAPE_ONLY_MIN = 0.6;
// 부품이 겹쳐도 배치가 전혀 다르면(百/甲 0.43) 닮아 보이지 않는다. 同/向이 0.53이다.
const PARTS_SHAPE_MIN = 0.45;
const MAX_STROKE_GAP = 3;
const SHAPE_ONLY_MAX_STROKES = 5;
// 口 하나(3획)만 겹치는 작은 글자끼리(石/右/句)는 닮지 않았다 — 겹친 획이 4획 이상이거나
// 거의 다(75%) 겹쳐야 한다(大/太는 3획이지만 75%).
const MIN_SHARED_STROKES = 4;
const COMPONENT_STRONG = 0.75;
const SIDE_POSITIONS = new Set(["left", "top"]);
const MOVED_PART_MIN = 0.6;
// 자리를 맞바꾼 쌍(3번 규칙)에서 "반대쪽"과, 그때 겹쳐 볼 때 뒤집는 방향.
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const FLIP_OF = { left: "h", right: "h", top: "v", bottom: "v" };

// 5번 규칙 — 사용자가 헷갈린다고 알려 준 쌍만 한 줄씩 더한다. 양쪽 모두에 서로 뜬다.
const EXTRA_SIMILAR = ["別列"];

const LEVEL_ORDER = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

/** flip: "h"면 좌우, "v"면 위아래를 뒤집어 찍는다(자리를 맞바꾼 쌍의 모양 비교). */
function raster(strokes, flip = null) {
  const g = new Uint8Array(GRID * GRID);
  for (const d of strokes) {
    for (const p of samplePath(d, 24)) {
      const x = flip === "h" ? 109 - p.x : p.x;
      const y = flip === "v" ? 109 - p.y : p.y;
      const cx = (x / 109) * GRID;
      const cy = (y / 109) * GRID;
      for (let y = Math.max(0, Math.floor(cy - 2)); y < Math.min(GRID, cy + 2); y++) {
        for (let x = Math.max(0, Math.floor(cx - 2)); x < Math.min(GRID, cx + 2); x++) {
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 < 2.2) g[y * GRID + x] = 1;
        }
      }
    }
  }
  return g;
}

function iou(a, b) {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    inter += a[i] & b[i];
    union += a[i] | b[i];
  }
  return union === 0 ? 0 : inter / union;
}

/** 한 한자 블록에서 획마다 "이 획을 품은 부품들"을 뽑는다. 1획짜리 부품은 뺀다(어디에나 있다). */
function parseStructure(char, block) {
  const stack = [];
  const strokes = []; // 획마다 그 획을 품은 부품 이름(뿌리 제외)
  const elementStrokes = new Map(); // 부품 → 획 수(여러 번 나오면 가장 큰 것)
  const positions = new Map(); // 부품 → 놓인 자리들(left·right·kamae…, 표시가 없으면 "none")
  const directParts = new Set(); // 뿌리 바로 밑의 부품(한 단계만 — 読의 言·売, 売 안의 士는 아니다)
  const directInfo = new Map(); // 뿌리 바로 밑 부품 → 그 자리·원래 글자(亻 → left·人) — 부수 페이지용
  // 부품 → 글자 전체로 본 자리들: 그 부품을 품은 뿌리 바로 밑 묶음의 자리(和의 木은 禾@left 안이라 left).
  // 자리를 맞바꾼 쌍(味의 木은 right, 和의 木은 left)을 찾는 데만 쓴다.
  const topPositions = new Map();
  const radicalEls = new Set(); // 이 글자의 부수로 표시된 부품(kvg:radical) — 4번 규칙에서 뺀다
  const tagRe = /<g\b([^>]*)>|<\/g>|<path\b/g;
  let t;
  while ((t = tagRe.exec(block))) {
    if (t[0].startsWith("<g")) {
      const el = /kvg:element="([^"]+)"/.exec(t[1]);
      const pos = /kvg:position="([^"]+)"/.exec(t[1]);
      const orig = /kvg:original="([^"]+)"/.exec(t[1]);
      const asRadical = /kvg:radical="/.test(t[1]);
      if (el && asRadical) radicalEls.add(el[1]);
      // 변·머리 안에 든 부품도 변·머리다 — 私의 왼쪽 禾 안의 木은 자기 자리가 "bottom"이어도
      // 글자 전체로 보면 왼쪽 변에 있다.
      const parentSide = stack.length > 0 && stack[stack.length - 1].side;
      const own = pos ? pos[1] : null;
      // 뿌리 바로 밑 묶음(이름이 없어도)은 자기 자리를, 그 아래는 물려받은 자리를 갖는다.
      const top = stack.length === 1 ? own : stack.length > 1 ? stack[stack.length - 1].top : null;
      stack.push({
        el: el ? el[1] : null,
        pos: own,
        top,
        side: parentSide || (own !== null && SIDE_POSITIONS.has(own)),
        // 뿌리 바로 밑의 부품인가 — 사이에 부품 이름이 붙은 묶음이 없어야 한다(이름 없는 묶음은 건너뛴다.
        // 向의 丿·冂를 묶은 이름 없는 kamae 묶음 같은 것).
        direct: !stack.slice(1).some((g) => g.el),
        orig: orig ? orig[1] : null,
        asRadical,
        count: 0,
      });
    } else if (t[0] === "</g>") {
      const g = stack.pop();
      if (!g) continue;
      if (stack.length > 0) {
        stack[stack.length - 1].count += g.count;
        if (g.el && g.el !== char && g.count >= 2) {
          elementStrokes.set(g.el, Math.max(elementStrokes.get(g.el) ?? 0, g.count));
          if (!positions.has(g.el)) positions.set(g.el, new Set());
          positions.get(g.el).add(g.pos ?? "none");
          if (!topPositions.has(g.el)) topPositions.set(g.el, new Set());
          topPositions.get(g.el).add(g.top ?? "none");
          if (g.direct) {
            directParts.add(g.el);
            directInfo.set(g.el, { pos: g.pos, orig: g.orig, asRadical: g.asRadical });
          }
        }
      }
    } else {
      stack[stack.length - 1].count += 1;
      strokes.push(stack.slice(1).filter((g) => g.el && g.el !== char));
    }
  }
  // 1획 부품은 획 목록에서도 뺀다.
  const strokeEls = strokes.map((gs) =>
    gs.filter((g) => elementStrokes.has(g.el)).map((g) => ({ el: g.el, pos: g.pos, side: g.side }))
  );
  return {
    strokeEls,
    elements: elementStrokes,
    positions,
    topPositions,
    radicalEls,
    directParts,
    directInfo,
  };
}

/** 부품 e가 a에서 b의 반대쪽에 놓였으면 a 쪽의 자리를, 아니면 null. 한 글자 안에 두 자리로 나오면 따지지 않는다. */
function swappedSide(a, b, e) {
  const pa = STRUCT[a].topPositions.get(e);
  const pb = STRUCT[b].topPositions.get(e);
  if (!pa || !pb || pa.size !== 1 || pb.size !== 1) return null;
  const [here] = pa;
  const [there] = pb;
  return OPPOSITE[here] === there ? here : null;
}

/**
 * a의 획 가운데 b와 자리를 맞바꾼 부품에 들어간 획 수와, 그 부품들이 a에서 놓인 자리들.
 * 味/和: 味의 口(left)·木(right)가 和에선 right·left — 7획, {left, right}.
 */
function swappedStrokes(a, b) {
  const sides = new Set();
  let covered = 0;
  for (const els of STRUCT[a].strokeEls) {
    let hit = false;
    for (const { el } of els) {
      const side = swappedSide(a, b, el);
      if (side) {
        sides.add(side);
        hit = true;
      }
    }
    if (hit) covered++;
  }
  return { covered, sides };
}

/**
 * 4번 규칙: 두 글자 모두 뿌리 바로 밑에 통째로 둔 같은 부품이 반대쪽에 놓였고 어느 쪽에서도 부수가 아니면,
 * 그 부품이 덮는 획 비율(작은 쪽)과 a 쪽 자리. 部/陪 → 咅, 8/11, right. 여럿이면 큰 쪽.
 */
function movedMainPart(a, b) {
  const na = STRUCT[a].strokeEls.length;
  const nb = STRUCT[b].strokeEls.length;
  let best = null;
  for (const p of STRUCT[a].directParts) {
    if (!STRUCT[b].directParts.has(p)) continue;
    if (STRUCT[a].radicalEls.has(p) || STRUCT[b].radicalEls.has(p)) continue;
    const side = swappedSide(a, b, p);
    if (!side) continue;
    const share = Math.min(STRUCT[a].elements.get(p) / na, STRUCT[b].elements.get(p) / nb);
    if (!best || share > best.share) best = { share, side };
  }
  return best;
}

/** a의 획 가운데 b와 같이 가진 부품(또는 b 자체)에 들어간 획 수. */
function coveredStrokes(a, b) {
  const sa = STRUCT[a];
  const sb = STRUCT[b];
  let covered = 0;
  for (const els of sa.strokeEls) {
    const shared = els.some(({ el, pos, side }) => {
      if (el !== b && !sb.elements.has(el)) return false;
      // 변·머리 자리의 부품은 세지 않는다 — 그건 "같은 부수"지 닮은 게 아니다(読/調, 安/宇).
      if (side) return false;
      // 같은 부품이라도 양쪽에 자리가 적혀 있고 그 자리가 다르면 닮아 보이지 않는다
      // (読의 왼쪽 言 / 誓의 아래 言). 자리 표시가 없는 쪽은 맞는 것으로 본다.
      const there = el === b ? null : sb.positions.get(el);
      if (!pos || !there || there.has("none") || there.has(pos)) return true;
      return false;
    });
    if (shared) covered++;
  }
  return covered;
}

const kanjiList = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "kanji.json"), "utf-8"));
const strokesByKanji = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "kanjivg.json"), "utf-8"));
const xmlPath = path.join(CACHE_DIR, "kanjivg.xml");
if (!fs.existsSync(xmlPath)) {
  console.error(`필요한 파일이 없습니다: ${xmlPath}`);
  console.error("먼저 실행: bash scripts/data/download.sh");
  process.exit(1);
}
const xml = fs.readFileSync(xmlPath, "utf-8");

const info = new Map(kanjiList.map((k) => [k.kanji, k]));
const STRUCT = {};
const blockRe = /<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g;
let m;
while ((m = blockRe.exec(xml))) {
  const char = String.fromCodePoint(parseInt(m[1], 16));
  if (!info.has(char) || !strokesByKanji[char]) continue;
  const s = parseStructure(char, m[2]);
  // kanjivg.json과 획 수가 다르면(같은 글자의 변형 블록) 버린다.
  if (s.strokeEls.length !== strokesByKanji[char].length) continue;
  STRUCT[char] = s;
}

const chars = Object.keys(STRUCT);
const rasters = Object.fromEntries(chars.map((c) => [c, raster(strokesByKanji[c])]));
const flippedRasters = new Map();
function flippedRaster(c, flip) {
  const key = c + flip;
  if (!flippedRasters.has(key)) flippedRasters.set(key, raster(strokesByKanji[c], flip));
  return flippedRasters.get(key);
}

function familiarity(c) {
  const k = info.get(c);
  return [LEVEL_ORDER[k.jlptLevel] ?? 5, k.frequency ?? 9999];
}
function byFamiliarity(a, b) {
  const [la, fa] = familiarity(a);
  const [lb, fb] = familiarity(b);
  return la - lb || fa - fb;
}

// ── 부수(한자가 아닌 부품) ─────────────────────────────────────────────────────────────
// 亻·氵·艹·宀처럼 앱 한자 목록(kanji.json)에 없지만 한자의 바로 밑 부품으로 자주 쓰이는 모양. 사용자 요청으로
// 이것들도 상세(뜻·원래 글자·자리·들어간 한자)를 갖는다. 전부 데이터에서 온다(LLM 아님):
//   - 자리·원래 글자: KanjiVG의 kvg:position·kvg:original(亻 → left·人)
//   - 뜻·한국 한자음·부수 번호: KANJIDIC2의 그 글자 항목. 원래 글자가 KanjiVG에 없으면 부수 번호를 유니코드
//     강희 부수 블록(U+2F00 + 번호 - 1)의 NFKC로 찾는다(冫 → 15 → 冫 자신이라 원래 글자 없음).
const kanjidicPath = path.join(CACHE_DIR, "kanjidic2-en.json");
if (!fs.existsSync(kanjidicPath)) {
  console.error(`필요한 파일이 없습니다: ${kanjidicPath}`);
  console.error("먼저 실행: bash scripts/data/download.sh");
  process.exit(1);
}
const kanjidic = new Map(
  JSON.parse(fs.readFileSync(kanjidicPath, "utf-8")).characters.map((c) => [c.literal, c])
);
function kanjidicInfo(ch) {
  const c = kanjidic.get(ch);
  if (!c) return null;
  const group = c.readingMeaning?.groups?.[0];
  const meanings = (group?.meanings ?? []).filter((m) => m.lang === "en").map((m) => m.value);
  const korean = (group?.readings ?? []).filter((r) => r.type === "korean_h").map((r) => r.value);
  const radical = (c.radicals ?? []).find((r) => r.type === "classical")?.value ?? null;
  return { meanings, korean, radical };
}
function kangxiChar(n) {
  return String.fromCodePoint(0x2f00 + n - 1).normalize("NFKC");
}

const RADICAL_MIN_USES = 3;
// 그 한자의 "부수"로 표시된(kvg:radical) 횟수. 이게 없는 부품은 소리 부분(侖·莫·喿)이나 가타카나 모양(マ)이라
// 부수 페이지로 만들지 않는다.
const RADICAL_MIN_MARKED = 2;
const KANA = /[぀-ヿ]/;
const radicalMarked = new Map(); // 부품 → 부수로 표시된 횟수
const radicalUses = new Map(); // 부품 → [쓰인 한자]
const radicalPos = new Map(); // 부품 → {자리: 횟수}
const radicalOrig = new Map(); // 부품 → {원래 글자: 횟수}
for (const c of chars) {
  for (const [el, d] of STRUCT[c].directInfo) {
    if (info.has(el)) continue;
    if (!radicalUses.has(el)) {
      radicalUses.set(el, []);
      radicalPos.set(el, {});
      radicalOrig.set(el, {});
    }
    radicalUses.get(el).push(c);
    if (d.asRadical) radicalMarked.set(el, (radicalMarked.get(el) ?? 0) + 1);
    const p = radicalPos.get(el);
    p[d.pos ?? "none"] = (p[d.pos ?? "none"] ?? 0) + 1;
    if (d.orig) {
      const o = radicalOrig.get(el);
      o[d.orig] = (o[d.orig] ?? 0) + 1;
    }
  }
}
const mostCommon = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

const radicals = {};
for (const [el, uses] of radicalUses) {
  if (uses.length < RADICAL_MIN_USES) continue;
  if ((radicalMarked.get(el) ?? 0) < RADICAL_MIN_MARKED || KANA.test(el)) continue;
  const own = kanjidicInfo(el);
  let orig = mostCommon(radicalOrig.get(el));
  if (orig && KANA.test(orig)) orig = null;
  if (!orig && own?.radical) {
    const k = kangxiChar(own.radical);
    if (k !== el) orig = k;
  }
  if (orig === el) orig = null;
  // 원래 글자는 부수 번호가 같을 때만 믿는다 — KanjiVG가 儿에 八을 적어 둔 글자가 있는데, 儿(10)과 八(12)은
  // 다른 부수다. 한쪽에 번호가 없으면(⻌ — KANJIDIC에 항목이 없다) KanjiVG를 그대로 따른다.
  let origInfo = orig ? kanjidicInfo(orig) : null;
  if (orig && own?.radical && origInfo?.radical && own.radical !== origInfo.radical) {
    orig = null;
    origInfo = null;
  }
  // "radical number 9"·"variant of radical 125"처럼 번호만 말하는 줄은 뜻이 아니다. "water radical (no. 85)"는
  // 이름은 남기고 번호 꼬리만 뗀다(번호는 n으로 따로 보여준다). 원본엔 괄호가 안 닫힌 줄·"n. 78"·"no.47"도 있다.
  const cleanMeanings = (list) =>
    list
      .filter((m) => !/^(radical number \d+|variant of radical \d+)$/i.test(m))
      .map((m) => m.replace(/\s*\(no?\.\s*\d+\)?\s*$/i, "").trim())
      .filter((m, i, all) => m && all.indexOf(m) === i);
  const meanings = cleanMeanings(own?.meanings ?? []);
  const origMeanings = cleanMeanings(origInfo?.meanings ?? []);
  const pos = mostCommon(radicalPos.get(el));
  uses.sort(byFamiliarity);
  radicals[el] = {
    ...(orig ? { o: orig } : {}),
    ...(own?.radical || origInfo?.radical ? { n: own?.radical ?? origInfo?.radical } : {}),
    ...(pos && pos !== "none" ? { pos } : {}),
    ...(meanings.length ? { m: meanings } : {}),
    ...(origMeanings.length ? { om: origMeanings.slice(0, 3) } : {}),
    ...((own?.korean.length ? own.korean : origInfo?.korean ?? []).length
      ? { k: (own?.korean.length ? own.korean : origInfo.korean)[0] }
      : {}),
    u: uses.join(""),
  };
}

const extraSimilar = new Map(); // 한자 → 직접 지정한 비슷한 한자들
for (const pair of EXTRA_SIMILAR) {
  const [a, b, ...rest] = [...pair];
  if (!STRUCT[a] || !STRUCT[b] || a === b || rest.length > 0) {
    throw new Error(`EXTRA_SIMILAR의 쌍이 잘못됐습니다: ${pair}`);
  }
  for (const [x, y] of [[a, b], [b, a]]) {
    if (!extraSimilar.has(x)) extraSimilar.set(x, new Set());
    extraSimilar.get(x).add(y);
  }
}

const result = {};
const usedIn = new Map();

for (const c of chars) {
  const n = STRUCT[c].strokeEls.length;
  // 부품 관계는 한 단계만 본다(사용자 요청). 끝까지 내려가면 口·日 같은 기본 한자가 거의 모든 글자에
  // 들어간 한자로 잡혀 목록이 그것들로 찼다. 그래서 読에는 言·売만, 士는 売 쪽에서 본다.
  // 앱 한자 목록에 없는 부품은 위의 부수(亻·氵…)일 때만 싣는다 — 누르면 부수 상세로 간다.
  const parts = [...STRUCT[c].directParts].filter((e) => (info.has(e) && STRUCT[e]) || radicals[e]);
  parts.sort((a, b) => STRUCT[c].elements.get(b) - STRUCT[c].elements.get(a));
  for (const p of parts) {
    if (radicals[p]) continue; // 부수의 "들어간 한자"는 kanji-radicals.json이 통째로 갖는다.
    if (!usedIn.has(p)) usedIn.set(p, []);
    usedIn.get(p).push(c);
  }

  const scored = [];
  for (const o of chars) {
    if (o === c) continue;
    if (extraSimilar.get(c)?.has(o)) {
      scored.push([o, Infinity]);
      continue;
    }
    const no = STRUCT[o].strokeEls.length;
    const gap = Math.abs(no - n);
    if (gap > MAX_STROKE_GAP) continue;
    const contains = STRUCT[c].elements.has(o) || STRUCT[o].elements.has(c);
    if (contains && gap > 1) continue;
    const coveredHere = coveredStrokes(c, o);
    const coveredThere = coveredStrokes(o, c);
    const comp = Math.min(coveredHere / n, coveredThere / no);
    const sharedStrokes = Math.min(coveredHere, coveredThere);
    const shape = iou(rasters[c], rasters[o]);
    const byParts =
      comp >= COMPONENT_MIN &&
      shape >= PARTS_SHAPE_MIN &&
      (sharedStrokes >= MIN_SHARED_STROKES || comp >= COMPONENT_STRONG);
    const byShape =
      gap <= 1 && Math.max(n, no) <= SHAPE_ONLY_MAX_STROKES && shape >= SHAPE_ONLY_MIN;
    let score = byParts || byShape ? 0.5 * comp + 0.5 * shape : -1;
    // 3) 자리를 맞바꾼 쌍. 옮긴 부품이 양쪽 자리(왼·오 또는 위·아래) 모두에 있어야 한다.
    if (gap <= 1) {
      const here = swappedStrokes(c, o);
      const both =
        (here.sides.has("left") && here.sides.has("right")) ||
        (here.sides.has("top") && here.sides.has("bottom"));
      if (both) {
        const swapComp = Math.min(here.covered / n, swappedStrokes(o, c).covered / no);
        if (swapComp >= COMPONENT_STRONG) {
          const [side] = here.sides;
          const mirrored = iou(rasters[c], flippedRaster(o, FLIP_OF[side]));
          score = Math.max(score, 0.5 * swapComp + 0.5 * mirrored);
        }
      }
      // 4) 한쪽 부품(소리 부분)만 자리를 옮긴 쌍.
      const moved = movedMainPart(c, o);
      if (moved && moved.share >= MOVED_PART_MIN) {
        const mirrored = iou(rasters[c], flippedRaster(o, FLIP_OF[moved.side]));
        score = Math.max(score, 0.5 * moved.share + 0.5 * Math.max(shape, mirrored));
      }
    }
    if (score < 0) continue;
    scored.push([o, score]);
  }
  // 뺄셈으로 비교하면 Infinity끼리 NaN이 된다.
  scored.sort((a, b) => (a[1] === b[1] ? 0 : b[1] > a[1] ? 1 : -1));
  const entry = {};
  const similar = scored.slice(0, MAX_SIMILAR).map(([o]) => o).join("");
  if (similar) entry.s = similar;
  if (parts.length) entry.p = parts.slice(0, MAX_PARTS).join("");
  result[c] = entry;
}

for (const [p, list] of usedIn) {
  list.sort(byFamiliarity);
  result[p].u = list.slice(0, MAX_USED_IN).join("");
}
for (const c of Object.keys(result)) if (Object.keys(result[c]).length === 0) delete result[c];

fs.writeFileSync(path.join(OUT_DIR, "kanji-relations.json"), JSON.stringify(result));
const count = (k) => Object.values(result).filter((e) => e[k]).length;
console.log(
  `kanji-relations.json: ${Object.keys(result).length}자 (비슷한 한자 ${count("s")} · 부품 ${count("p")} · 들어간 한자 ${count("u")})`
);

fs.writeFileSync(path.join(OUT_DIR, "kanji-radicals.json"), JSON.stringify(radicals));
console.log(`kanji-radicals.json: 부수 ${Object.keys(radicals).length}개 (${Object.keys(radicals).join("")})`);
