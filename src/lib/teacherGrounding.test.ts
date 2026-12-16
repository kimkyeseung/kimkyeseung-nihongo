import { describe, expect, it } from "vitest";
import curriculumData from "../data/curriculum.json";
import type { Curriculum } from "../types/curriculum";
import {
  GROUNDING_MAX_GRAMMAR,
  GROUNDING_MAX_WORDS,
  buildTeacherGrounding,
  deinflect,
  findGroundingWords,
  japaneseRuns,
} from "./teacherGrounding";

// 선생님 질문 옆에 붙이는 사전 참고. 모델은 "앱 사전"이라고 적힌 줄을 믿는다 — 여기서 활용형을 엉뚱한
// 사전형으로 되돌리거나(行った → 行う) 가나 조각을 엉뚱한 낱말로 잡으면(わたし → 綿) 모델이 그걸 그대로
// 설명한다. 화면도 콘솔도 조용하다.

const curriculum = curriculumData as unknown as Curriculum;
const ground = (q: string) => buildTeacherGrounding([q], curriculum) ?? "";
const lemma = (text: string) => deinflect(text)?.word ?? null;

describe("deinflect — 활용형을 사전형으로", () => {
  it.each([
    ["読みました", "読む"],
    ["読んだ", "読む"],
    ["降って", "降る"],
    ["持って", "持つ"],
    ["書いてください", "書く"],
    ["食べます", "食べる"],
    ["見ません", "見る"],
    ["来ました", "来る"],
    ["勉強して", "勉強"],
    ["寒かった", "寒い"],
    ["安くて", "安い"],
    ["行きたい", "行く"],
    ["分かりません", "分かる"],
  ])("%s → %s", (text, expected) => expect(lemma(text)).toBe(expected));

  // 커리큘럼 예문 전수로 잡은 오답들.
  it("行った는 行う가 아니라 行く", () => expect(lemma("行った")).toBe("行く"));
  it("抜けない는 가능형 부정(抜く)이 아니라 1단 抜ける", () => expect(lemma("抜けない")).toBe("抜ける"));
  it("가나 한 글자 어간은 흔한 N5 동사가 아니면 버린다", () => {
    expect(lemma("ついた")).toBeNull(); // 吐く로 잡혔다
    expect(lemma("させます")).not.toBe("注す");
  });
  it("가나 어간에는 する 규칙을 걸지 않는다", () => expect(lemma("ほんとうします")).toBeNull());
  it("사전형 자체는 여기서 안 잡는다(분절 몫)", () => expect(lemma("読む")).toBeNull());
});

describe("findGroundingWords — 분절보다 길게 잡히면 활용형이 이긴다", () => {
  it("「読みました」를 名詞 読み가 아니라 動詞 読む로", () => {
    const { words } = findGroundingWords("部屋で本を読みました。");
    expect(words.map((w) => w.entry.word)).toContain("読む");
    expect(words.map((w) => w.entry.word)).not.toContain("読み");
  });
  it("낱말로 못 잡은 한자는 따로 돌려준다", () => {
    expect(findGroundingWords("見に行く").kanji).toContain("見");
  });
});

describe("buildTeacherGrounding", () => {
  it("동사에는 사전형·문장 속 형태·활용표가 붙는다", () => {
    const g = ground("部屋で本を読みました。 이 문장 뜻이 뭐야?");
    expect(g).toContain("- 読む (よむ)");
    expect(g).toContain("문장 속 「読みました」");
    expect(g).toContain("ない형 読まない");
    expect(g).toContain("て형 読んで");
  });

  it("한국어 뜻은 앞 세 개까지 — 本이 「이」로만 나가지 않는다", () => {
    // 사전의 한국어 뜻은 JMDict 뜻 순서를 따른다(명사 「책」이 앞). 예전에는 「이 / 책」 순서였다.
    expect(ground("本を読む")).toMatch(/- 本 \(ほん\).*뜻: 책 \/ 자루, 개비/);
  });

  it("가나 두 글자 이하 조각·조사·조동사는 싣지 않는다 — わたし가 綿(목화)로 나갔다", () => {
    const g = ground("わたしは食べ物にまじめだ");
    expect(g).not.toContain("綿");
    expect(g).not.toMatch(/^- (は|に|だ) /m);
    expect(g).toContain("- 食べ物 (たべもの)");
  });

  it("가나로 쓰는 동사는 표제어·활용형도 가나로", () => {
    const g = ground("毎日日本語を勉強しています");
    expect(g).toContain("- いる ·");
    expect(g).toContain("ます형 います");
    expect(g).not.toContain("居ます");
  });

  it("커리큘럼 문형을 같이 싣는다", () => {
    expect(ground("日本へ行くために、お金を貯めています。")).toContain("- 〜ために (N4)");
    // 커리큘럼이 없으면 문형 없이 낱말만
    expect(buildTeacherGrounding(["日本へ行くために"], null)).not.toContain("[문형 참고]");
  });

  it("한국어만 있는 질문은 null", () => {
    expect(buildTeacherGrounding(["물을 마신다는 일본어로?"], curriculum)).toBeNull();
    expect(buildTeacherGrounding([], curriculum)).toBeNull();
  });

  it("머리말이 '지어내지 말라'와 '학습자가 쓴 글이 아니다'를 말한다", () => {
    const g = ground("面白い映画");
    expect(g.startsWith("[사전 참고]")).toBe(true);
    expect(g).toContain("지어내지 마세요");
    expect(g).toContain("학습자가 쓴 글이 아닙니다");
  });

  it("긴 지문을 넣어도 낱말·문형 줄 수에 상한이 있다", () => {
    const long = "昨日は友達と映画を見に行きました。それから、レストランで晩ご飯を食べて、駅まで歩いて帰りました。".repeat(4);
    const g = ground(long);
    const lines = g.split("\n");
    const grammarAt = lines.indexOf("[문형 참고]");
    const wordLines = (grammarAt === -1 ? lines : lines.slice(0, grammarAt)).filter((l) => l.startsWith("- "));
    expect(wordLines.length).toBeLessThanOrEqual(GROUNDING_MAX_WORDS);
    if (grammarAt !== -1) expect(lines.length - grammarAt - 1).toBeLessThanOrEqual(GROUNDING_MAX_GRAMMAR);
  });

  it("커리큘럼 예문 전부에서 깨지지 않고, 되돌린 사전형은 동사·형용사·する명사다", () => {
    for (const level of curriculum.levels) {
      for (const unit of level.units) {
        for (const point of unit.grammarPoints) {
          expect(() => buildTeacherGrounding([point.example], curriculum)).not.toThrow();
          for (const run of japaneseRuns(point.example)) {
            for (const { entry, text } of findGroundingWords(run).words) {
              if (text === entry.word || text === entry.reading) continue;
              expect(entry.pos.some((p) => /^(v|adj-i)/.test(p)), `${text} → ${entry.word}`).toBe(true);
            }
          }
        }
      }
    }
  });
});

describe("히라가나로만 쓴 문장 — 읽기로 찾는다", () => {
  const words = (text: string) => japaneseRuns(text).flatMap((run) => findGroundingWords(run).words.map((w) => w.entry.word));

  it("실제로 받은 질문: 띄어 쓴 히라가나의 낱말을 다 찾는다 — 모델이 おとしより를 「떨어져서」로 지어냈다", () => {
    const g = ground("「おとしよりに ざせきを ゆずりました。すると、たいへん よろこんでくれました。」");
    expect(g).toContain("- お年寄り (おとしより)");
    expect(g).toContain("- 座席 (ざせき)");
    expect(g).toContain("- 譲る (ゆずる)");
    expect(g).toContain("문장 속 「ゆずりました」");
    expect(g).toContain("- 大変 (たいへん)"); // 対辺(N1)도 같은 읽기지만 흔한 낱말은 大変 하나다
    expect(g).toContain("- 喜ぶ (よろこぶ)"); // 부사 喜んで(기꺼이)가 아니라 喜ぶ의 て형
    expect(g).not.toContain("기꺼이");
  });

  it("동음어가 갈리면 싣지 않는다", () => {
    expect(words("きかいが こわれました")).not.toContain("機械");
    expect(words("きかいが こわれました")).not.toContain("機会");
    // あつかった는 扱う(あつかう)의 た형으로도, 暑い·熱い의 과거로도 읽힌다.
    expect(words("きのうは あつかったです")).not.toContain("扱う");
  });

  it("낱말 + 조사가 다른 낱말의 읽기와 같으면 싣지 않는다 — かれは(彼は)가 枯葉로 잡혔다", () => {
    expect(words("かれは がくせいです")).not.toContain("枯葉");
    expect(words("かれは がくせいです")).toContain("学生");
  });

  it("붙여 쓴 글의 한가운데서는 읽기로 찾지 않는다 — にがくせい가 苦い로 잡혔다", () => {
    const found = words("きょうしつにがくせいがいます");
    expect(found).toContain("教室"); // 글의 첫머리는 찾는다
    expect(found).not.toContain("苦い");
    expect(words("しんせつなひとです")).not.toContain("刹那");
  });

  it("동사의 한가운데를 낱말로 자르지 않는다 — あいました가 合間(あいま) + した로 잡혔다", () => {
    // 会う·合う·遭う 중 무엇인지 못 고르자 한 글자씩 줄여 あいま(합간)를 실었다.
    expect(words("ともだちに あいました")).not.toContain("合間");
    expect(words("えきで あいました")).not.toContain("合間");
    expect(words("あいましょう")).not.toContain("合間");
    // する 명사 뒤의 した·して는 그대로 받는다.
    expect(words("ねぼうしたせいでちこくしました。")).toContain("寝坊");
    expect(words("そつぎょうしていらい、あっていません。")).toContain("卒業");
  });

  it("가나로 쓴 来る가 앞 글자와 한 동사면 来る로 싣지 않는다 — いきました가 来る로 잡혔다", () => {
    for (const q of ["ひとりで いきました", "せんせいに ききました", "えきまであるきました", "あさ おきました", "させていただきます", "歌いたくなかったのに"]) {
      expect(words(q), q).not.toContain("来る");
    }
    for (const q of ["ともだちがきました", "日本にきました", "にほんに きました", "もってきました", "きて ください", "こない"]) {
      expect(words(q), q).toContain("来る");
    }
    expect(words("できました")).toContain("出来る");
  });

  it("부사 初めて를 初める(そめる)로 되돌리지 않는다", () => {
    expect(words("初めてみました")).toContain("初めて");
    expect(words("初めてみました")).not.toContain("初める");
    // 히라가나면 始める + みる로도, 初めて + 見る로도 읽혀서 싣지 않는다.
    expect(words("はじめてみました")).not.toContain("始める");
    // 부사와 동사의 한자가 같으면(喜んで·喜ぶ) 보조동사 앞은 동사다.
    expect(words("喜んでいます")).toContain("喜ぶ");
    expect(words("よろこんでいます")).toContain("喜ぶ");
  });

  it("보조동사 앞이 아니면 て형으로 몰지 않는다 — 喜んで手伝います의 喜んで는 부사", () => {
    expect(words("喜んで手伝います")).toContain("喜んで");
    expect(words("喜んでくれました")).toContain("喜ぶ");
    expect(words("謹んでお祝い申し上げます")).not.toContain("慎む"); // お祝い의 お는 おく가 아니다
  });

  it("커리큘럼 예문의 히라가나 읽기에서 읽기로 찾은 한자 낱말은 한자 예문에도 있다", () => {
    for (const level of curriculum.levels) {
      for (const unit of level.units) {
        for (const point of unit.grammarPoints) {
          if (!point.exampleReading) continue;
          for (const run of japaneseRuns(point.exampleReading)) {
            for (const { entry, text } of findGroundingWords(run).words) {
              // 가나로 쓰는 단어(uk)는 예전부터 표기 규칙으로 찾던 것이라 여기서 보지 않는다. 来る는 본다 —
              // 「にほんへいきたいです」의 きた가 来る로 잡혔다. 한자 예문도 가나로 쓴 낱말(「もみじ」 → 紅葉)은
              // 한자를 비교할 수 없다.
              if (entry.usuallyKana || point.example.includes(text)) continue;
              const kanji = [...entry.word].filter((ch) => /[㐀-鿿々]/.test(ch));
              for (const ch of kanji) expect(point.example, `${point.exampleReading} → ${entry.word}`).toContain(ch);
            }
          }
        }
      }
    }
  });
});

describe("japaneseRuns", () => {
  it("한국어 질문 속 일본어 구간만 뽑는다", () => {
    expect(japaneseRuns("「どこにいたの？」 이 문장이 어떤 의미야?")).toEqual(["「どこにいたの？」"]);
    expect(japaneseRuns("조사 だけ 알려줘")).toEqual(["だけ"]);
    expect(japaneseRuns("、。")).toEqual([]); // 문장부호뿐인 구간
  });
});
