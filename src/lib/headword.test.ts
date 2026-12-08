import { describe, expect, it } from "vitest";
import dictionary from "../data/dictionary.json";
import { getKanjiEntry } from "./kanji";
import { kanaHeadwordReason, nonJoyoKanji } from "./headword";
import type { WordEntry } from "../types/dictionary";

const words = dictionary as WordEntry[];
const isJoyo = (ch: string) => Boolean(getKanjiEntry(ch));
const find = (word: string, reading: string) => words.find((w) => w.word === word && w.reading === reading)!;
const reason = (word: string, reading: string) => kanaHeadwordReason(find(word, reading), isJoyo);

describe("kanaHeadwordReason", () => {
  it("상용한자 밖의 글자가 들면 가나로", () => {
    expect(reason("姪", "めい")).toBe("non-joyo");
    expect(nonJoyoKanji("姪", isJoyo)).toEqual(["姪"]);
  });

  it("사전이 보통 가나로 쓴다고 표시한 단어는 가나로", () => {
    expect(reason("下さい", "ください")).toBe("usually-kana");
    expect(reason("沢山", "たくさん")).toBe("usually-kana");
    expect(reason("為", "ため")).toBe("usually-kana");
  });

  it("상용한자로 보통 쓰는 단어는 그대로", () => {
    expect(reason("国", "くに")).toBeNull();
    expect(reason("食べる", "たべる")).toBeNull();
    expect(reason("日本語", "にほんご")).toBeNull();
  });

  it("々는 한자 한 글자로 치지 않는다", () => {
    expect(nonJoyoKanji("人々", isJoyo)).toEqual([]);
    expect(reason("人々", "ひとびと")).toBeNull();
  });

  it("가나뿐인 단어는 바꿀 것이 없다", () => {
    expect(kanaHeadwordReason({ word: "ここ", reading: "ここ" }, isJoyo)).toBeNull();
    expect(kanaHeadwordReason({ word: "ここ", reading: "" }, isJoyo)).toBeNull();
  });
});
