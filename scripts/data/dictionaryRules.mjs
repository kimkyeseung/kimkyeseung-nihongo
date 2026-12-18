// build-dictionary.mjs가 쓰는 판정 규칙 — 원본 파일 없이 테스트할 수 있게 떼어 냈다
// (dictionaryRules.test.mjs). 둘 다 틀려도 빌드는 조용히 성공하고, 화면에는 그럴듯한 급수와
// 뜻이 뜬다(段々이 N1·「계단」으로 나왔다).

/**
 * 한국어 위키낱말사전(kaikki.org)의 품사 → 그 품사에 해당하는 JMDict 품사 코드.
 *
 * 가나 표제어의 뜻을 어느 단어에 붙일지 가르는 데만 쓴다 — だんだん 표제어에는 명사(계단)·부사(점점)·
 * 감탄사(산인 사투리 「고맙다」)가 같이 있는데, 사전에서는 段々(부사·명사)과 だんだん(감탄사)이 다른
 * 항목이다. 여기 없는 품사(어간·한자·고유 명사…)는 어느 단어에도 맞지 않는 것으로 본다.
 */
const WIKI_POS_TO_JMDICT = {
  // な형용사·대명사를 명사로 싣는 일이 많아서(自分 「자기 자신」) adj-na·pn도 명사로 받는다.
  noun: ["n", "n-suf", "n-pref", "n-t", "n-adv", "adj-no", "adj-na", "pn"],
  pron: ["pn"],
  // 위키는 조동사(たい·ない)를 동사로 싣는다.
  verb: ["aux-v", "aux", "aux-adj", "cop", "vt", "vi", "vs", "vs-i", "vs-s", "vs-c", "vk", "vz", "vr", "v-unspec"],
  // 조동사 ない(aux-adj)는 형용사로 받지 않는다 — 위키의 형용사 ない는 「없다」(無い)다.
  adj: ["adj-i", "adj-ix", "adj-na", "adj-no", "adj-f", "adj-t", "adj-ku", "adj-shiku", "adj-nari"],
  adv: ["adv", "adv-to"],
  intj: ["int"],
  conj: ["conj"],
  particle: ["prt"],
  adnominal: ["adj-pn"],
  // 위키는 〜そう·〜らしい 같은 조동사를 접미사로도 싣는다.
  suffix: ["suf", "n-suf", "ctr", "aux", "aux-v", "aux-adj"],
  prefix: ["pref", "n-pref"],
  num: ["num"],
  phrase: ["exp"],
};

/** JMDict 품사 목록 중 위키 품사에 맞는 코드들. 동사는 활용 종류 코드(v1·v5k…)가 많아 접두사로 본다. */
function matchedCodes(wikiPos, jmdictPos) {
  const codes = WIKI_POS_TO_JMDICT[wikiPos];
  if (!codes) return [];
  return jmdictPos.filter((p) => codes.includes(p) || (wikiPos === "verb" && /^v[1245]/.test(p)));
}

/** 위키 품사가 JMDict 품사 목록과 맞는가. */
export function wikiPosMatches(wikiPos, jmdictPos) {
  return matchedCodes(wikiPos, jmdictPos).length > 0;
}

/** 표기가 가나뿐인가(장음 ー 포함). */
export function isKanaOnly(text) {
  return /^[぀-ヿー]+$/.test(text);
}

const tagKey = (tag) => `${tag.text}|${tag.level}`;

/**
 * JLPT 급수를 정한다. 원본(JMDict_Extended)은 급수를 **표기 글자마다** 붙이는데, 급수 목록의
 * 글자를 그대로 대조해 붙인 것이라 두 가지가 틀린다.
 *
 * 1. **가나로 쓰는 한자 단어**(JMDict `uk` — 段々·貴方·沢山)는 한자 표기에 엉뚱한 급수가 붙어 있다
 *    (貴方 N1, 가나 あなた N5). 예전 빌드는 한자 표기를 먼저 봐서 あなた·たくさん·おいしい가 N1로
 *    나왔다(230개). 학습자가 보는 건 가나 표기이므로 가나 쪽 급수를 보고, 둘 다 있으면 쉬운 쪽을 쓴다.
 * 2. **같은 가나를 가진 다른 단어**도 그 급수를 받는다. 「だんだん」이 N5 목록에 있으니 산인 사투리
 *    だんだん(고맙다)도 N5, 「どう」 때문에 堂·動이 N5다. 그래서 가나 표기 급수는 그 가나로 **실제로
 *    쓰는** 단어(가나 단어 또는 uk) 중 흔한 단어가 가져가고, 나머지는 급수 없음(null)이 된다.
 *    가나로 쓰는 한자 단어끼리 겹치면(측 側·蕎麦의 そば) 한자 표기 급수가 쉬운 쪽 하나만 가져가고,
 *    그것도 같으면(掛かる·罹る) 아무도 안 가져가 한자 표기 급수로 남는다 — 고를 근거가 없다.
 *
 * 조사는 예전 그대로 둔다(급수가 없으면 부르는 쪽이 N5로 본다).
 *
 * @param {Array<{kanjiLevel?: number, kanaTag?: {text: string, level: number}, isParticle: boolean,
 *   kanaWritten: boolean, usuallyKana: boolean, common: boolean}>} entries
 * @returns {Array<number | null>} 급수 숫자(5 = N5)
 */
export function assignJlptLevels(entries) {
  const holders = new Map();
  entries.forEach((e, i) => {
    if (!e.kanaTag) return;
    const key = tagKey(e.kanaTag);
    if (!holders.has(key)) holders.set(key, []);
    holders.get(key).push(i);
  });

  const owners = new Map();
  for (const [key, idxs] of holders) {
    const claim = idxs.filter((i) => entries[i].kanaWritten || entries[i].usuallyKana);
    const good = claim.filter((i) => entries[i].common);
    let pool = good.length ? good : claim.length ? claim : idxs;
    const ukRivals = pool.filter((i) => entries[i].usuallyKana && !entries[i].kanaWritten);
    if (ukRivals.length > 1) {
      const best = Math.max(...ukRivals.map((i) => entries[i].kanjiLevel ?? 0));
      const top = ukRivals.filter((i) => (entries[i].kanjiLevel ?? 0) === best);
      pool = pool.filter((i) => !ukRivals.includes(i) || (top.length === 1 && top[0] === i));
    }
    owners.set(key, new Set(pool));
  }

  return entries.map((e, i) => {
    if (e.isParticle) return e.kanjiLevel ?? e.kanaTag?.level ?? null;
    const kana = e.kanaTag && owners.get(tagKey(e.kanaTag)).has(i) ? e.kanaTag.level : undefined;
    if (e.kanaWritten) return kana ?? null;
    if (e.usuallyKana && kana) return Math.max(kana, e.kanjiLevel ?? 0);
    return e.kanjiLevel ?? kana ?? null;
  });
}

const HANGUL = /[가-힣]/;

/**
 * 뜻이 아니라 글자·한자음 설명인 줄. 画의 뜻이 「어간의 하나」, 조사 て의 첫 뜻이 「가나 중에서 た행의
 * 4번째 문자」로 나왔다(150개 항목, 그중 60개는 이것뿐이었다 — 그러면 화면이 영어 뜻으로 돌아간다).
 * 같은 말을 「음독의 하나」(様·乳), 「어소의 하나」(相), 「어간이 하나」(共 — 원본 오타)로도 쓴다.
 */
const NOT_A_MEANING = [
  /^(어간|어소|음독|훈독)[의이] 하나$/,
  /^다음 단어를 만듦$/,
  /상용한자 표[내외] ?음훈/,
  /^표외한자/,
  /행의 .*(문자|글자)$/,
];

/**
 * kaikki.org JSONL 줄들 → 표제어별 `{ pos, glosses }` 목록(파일 순서 그대로).
 * 한글이 없는 뜻풀이는 버린다 — 표제어를 되풀이한 것(何時か → "何時か")이나 일본어 설명만 남은
 * 항목이 섞여 있다. 글자 설명(NOT_A_MEANING)도 버린다.
 */
export function buildKoreanGlossIndex(lines) {
  const byWord = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line);
    const glosses = [];
    for (const sense of entry.senses ?? []) {
      for (const raw of sense.glosses ?? []) {
        const gloss = raw.trim().replace(/\.+$/, "").trim();
        if (!gloss || !HANGUL.test(gloss)) continue;
        if (NOT_A_MEANING.some((re) => re.test(gloss))) continue;
        glosses.push(gloss);
      }
    }
    if (glosses.length === 0) continue;
    if (!byWord.has(entry.word)) byWord.set(entry.word, []);
    byWord.get(entry.word).push({ pos: entry.pos, glosses });
  }
  return byWord;
}

/**
 * 사전 항목마다 한국어 뜻을 고른다.
 *
 * - **한자 표기가 같은 표제어**의 뜻은 그대로 싣는다(예전 규칙). 한자 표기가 같으면 같은 단어다.
 * - **가나 표제어**(だんだん)의 뜻은 그 가나로 **실제로 쓰는** 항목에만 붙인다 — 가나 단어, 그리고
 *   가나로 쓰는 한자 단어(uk, 段々). 동음이의어가 많아서 **품사가 맞는 뜻만** 붙이고, 같은 품사를
 *   여럿이 노리면 흔한 단어가 가져간다. 그래서 だんだん의 부사 뜻 「점점」은 段々에, 감탄사 뜻은 사투리
 *   だんだん에 간다. 예전에는 가나 표제어를 아예 안 읽어서 段々에 명사 뜻만 붙었고, 가나 단어
 *   だんだん에는 세 품사의 뜻이 전부 붙었다.
 *   **동음이의어가 있으면 붙이지 않는다 (처음 판에서 실제로 틀렸다).** 품사만 맞춰서는 掬う(すくう)에
 *   「구하다」(救う)가, 側(そば)의 첫 뜻에 「메밀국수」(蕎麦)가, 摂る(とる)에 「잡다」(取る)가 붙었다.
 *   그래서 ① 같은 읽기·같은 품사 코드의 **한자로 쓰는 단어**(救う — 둘 다 v5u)가 사전에 있으면 uk 단어는
 *   그 가나 표제어 뜻을 안 가져가고, ② 가나로 쓰는 한자 단어 둘이 같은 뜻을 노리면(側·蕎麦) 둘 다 안 가져간다. ③ 다른 항목이
 *   한자 표기로 이미 가진 뜻(かり의 「사냥」 = 狩り)도 가져오지 않는다. 틀린 뜻을 싣느니 영어 뜻이 낫다.
 *   uk가 아닌 한자 단어에는 가나 표제어 뜻을 붙이지 않는다 — 읽기로 이으면 下吏(かり)에 「사냥」이
 *   붙는다(scripts/data/README.md).
 * - 품사가 안 맞는 가나 표제어 뜻은 원칙적으로 붙이지 않는다 — 조사 かい에 「회, 횟수」(回)가, 조동사
 *   たい에 「도미」(鯛)가 붙어 있었다. 예외 하나: 그 가나로 쓰는 항목이 **가나 단어 하나뿐이고 품사가 맞는
 *   뜻을 하나도 못 받았으면** 품사가 안 맞는 뜻도 받는다. 위키의 품사 표시가 들쭉날쭉해서(つつ는 연어,
 *   のに는 접속사, ばかり는 부사) 이게 없으면 조사·인사말 뜻이 통째로 빠진다.
 * - 순서는 JMDict 뜻 순서를 따른다(첫 뜻의 품사에 맞는 뜻이 앞). 화면은 첫 줄을 대표 뜻으로 쓴다.
 *
 * @param {Array<{word: string, reading: string, kanaWritten: boolean, usuallyKana: boolean,
 *   common: boolean, senses: Array<{pos: string[]}>}>} entries
 * @param {Map<string, Array<{pos: string, glosses: string[]}>>} index buildKoreanGlossIndex 결과
 * @returns {Array<string[] | undefined>}
 */
export function assignKoreanMeanings(entries, index, max = 4) {
  const allPos = entries.map((e) => [...new Set(e.senses.flatMap((s) => s.pos))]);
  /** 항목별 후보 `{ pos, glosses, trusted }` — trusted는 한자 표기가 같은 표제어에서 온 것. */
  const picked = entries.map(() => []);

  // 다른 항목이 한자 표기로 가진 뜻(읽기별)
  const ownedByReading = new Map();
  entries.forEach((e, i) => {
    if (e.kanaWritten) return;
    for (const w of index.get(e.word) ?? []) {
      picked[i].push({ ...w, trusted: true });
      if (!ownedByReading.has(e.reading)) ownedByReading.set(e.reading, new Map());
      const owned = ownedByReading.get(e.reading);
      for (const g of w.glosses) {
        if (!owned.has(g)) owned.set(g, new Set());
        owned.get(g).add(i);
      }
    }
  });

  // 그 가나로 실제로 쓰는 항목
  const claimants = new Map();
  entries.forEach((e, i) => {
    const kana = e.kanaWritten ? e.word : e.usuallyKana ? e.reading : null;
    if (!kana) return;
    if (!claimants.has(kana)) claimants.set(kana, []);
    claimants.get(kana).push(i);
  });

  // 그 가나로 읽지만 한자로 쓰는 항목(救う·足) — 가나 표제어가 이 단어를 설명한 것일 수 있다
  const kanjiWrittenByReading = new Map();
  entries.forEach((e, i) => {
    if (e.kanaWritten || e.usuallyKana) return;
    if (!kanjiWrittenByReading.has(e.reading)) kanjiWrittenByReading.set(e.reading, []);
    kanjiWrittenByReading.get(e.reading).push(i);
  });

  /** 품사가 안 맞아 미뤄 둔 뜻 — 그 항목이 아무것도 못 받았을 때만 쓴다. */
  const fallback = entries.map(() => []);
  for (const [kana, idxs] of claimants) {
    const owned = ownedByReading.get(kana);
    const notOwnedElsewhere = (i, glosses) =>
      glosses.filter((g) => {
        const others = owned?.get(g);
        return !others || others.has(i);
      });
    const homophones = kanjiWrittenByReading.get(kana) ?? [];
    for (const w of index.get(kana) ?? []) {
      // ① 같은 코드로 맞는 동음이의어가 있으면 uk 단어는 못 가져간다. 품사 이름만 보면 双(そう)의 n-suf
      // 때문에 조동사 そう(aux)가 위키 「접미사」 뜻(~인 모양이다)을 못 받았다. 가나 단어는 표기가 표제어와
      // 똑같으니 막지 않는다 — 막으면 ランプ(洋灯)·ほど(程)처럼 같은 말의 한자 표기 항목 때문에 뜻이 빠진다.
      const clashing = new Set(homophones.flatMap((h) => matchedCodes(w.pos, allPos[h])));
      const matching = idxs.filter((i) => {
        const codes = matchedCodes(w.pos, allPos[i]);
        if (codes.length === 0) return false;
        return entries[i].kanaWritten || !codes.some((c) => clashing.has(c));
      });
      const common = matching.filter((i) => entries[i].common);
      let takers = common.length ? common : matching;
      const ukTakers = takers.filter((i) => !entries[i].kanaWritten);
      if (ukTakers.length > 1) takers = takers.filter((i) => entries[i].kanaWritten); // ②
      for (const i of takers) {
        const glosses = notOwnedElsewhere(i, w.glosses);
        if (glosses.length) picked[i].push({ pos: w.pos, glosses, trusted: false });
      }
      // 품사가 안 맞는 뜻은 같은 품사의 동음이의어가 아예 없을 때만 미뤄 둔다(조사 かね에 「금속」이 붙지 않게).
      if (matching.length === 0 && clashing.size === 0 && idxs.length === 1 && entries[idxs[0]].kanaWritten) {
        const glosses = notOwnedElsewhere(idxs[0], w.glosses);
        if (glosses.length) fallback[idxs[0]].push({ pos: w.pos, glosses, trusted: false });
      }
    }
  }

  return entries.map((e, i) => {
    const cands = picked[i].length ? picked[i] : fallback[i];
    if (cands.length === 0) return undefined;
    const out = [];
    const used = new Set();
    const take = (c) => {
      if (used.has(c)) return;
      used.add(c);
      out.push(...c.glosses);
    };
    for (const sense of e.senses) {
      for (const c of cands) if (wikiPosMatches(c.pos, sense.pos)) take(c);
    }
    for (const c of cands) take(c);
    const result = [...new Set(out)].slice(0, max);
    return result.length ? result : undefined;
  });
}

/**
 * 손으로 바로잡는 목록(koreanMeaningFixes.mjs)을 한국어 뜻에 적용한다 — `add`(손으로 쓴 뜻)가 맨 앞,
 * 그다음 `lead`(원본 뜻을 앞으로), 나머지 원본 뜻이 원래 순서로 뒤따르고 `drop`은 뺀다.
 *
 * **조용히 넘어가지 않는다.** 없는 id, word·reading이 다른 항목, 원본에 없는 `lead`·`drop` 글은 전부 오류다 —
 * 원본(위키·JMDict)이 바뀌었는데 목록이 그대로면, 고친다고 적어 둔 단어가 아무 일 없이 예전 모양으로 돌아간다.
 *
 * @param {Array<{id: string, word: string, reading: string}>} entries
 * @param {Array<string[] | undefined>} meanings entries와 같은 순서(assignKoreanMeanings 결과)
 * @param {Array<{id: string, word: string, reading: string, add?: string[], lead?: string[], drop?: string[]}>} fixes
 * @returns {Array<string[] | undefined>}
 */
export function applyKoreanMeaningFixes(entries, meanings, fixes, max = 4) {
  const out = [...meanings];
  const indexById = new Map(entries.map((e, i) => [e.id, i]));
  const seen = new Set();
  for (const fix of fixes) {
    const where = `한국어 뜻 고침 ${fix.id}(${fix.word})`;
    if (seen.has(fix.id)) throw new Error(`${where}: 같은 id가 두 번 있다`);
    seen.add(fix.id);
    const i = indexById.get(fix.id);
    if (i === undefined) throw new Error(`${where}: 사전에 없는 id`);
    const e = entries[i];
    if (e.word !== fix.word || e.reading !== fix.reading) {
      throw new Error(`${where}: 사전 항목은 ${e.word}(${e.reading})`);
    }
    const current = out[i] ?? [];
    const lead = fix.lead ?? [];
    const drop = new Set(fix.drop ?? []);
    for (const g of [...lead, ...drop]) {
      if (!current.includes(g)) throw new Error(`${where}: 원본 뜻에 「${g}」가 없다 — 지금 원본: ${JSON.stringify(current)}`);
    }
    const rest = current.filter((g) => !drop.has(g) && !lead.includes(g));
    const next = [...new Set([...(fix.add ?? []), ...lead, ...rest])].slice(0, max);
    out[i] = next.length ? next : undefined;
  }
  return out;
}
