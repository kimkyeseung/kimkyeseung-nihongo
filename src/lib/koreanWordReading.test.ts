import { describe, expect, it } from "vitest";
import dictionary from "../data/dictionary.json";
import { getKoreanReadingForWord } from "./kanji";

// 틀려도 화면에는 그럴듯한 한글이 뜬다 — 規則이 「규즉」으로 나온다는 보고를 받고 만들었다.
function check(cases: Record<string, string>) {
  for (const [word, sound] of Object.entries(cases)) expect(`${word} ${getKoreanReadingForWord(word)}`).toBe(`${word} ${sound}`);
}

describe("단어의 한국 한자음", () => {
  it("KANJIDIC2의 첫 음이 아니라 훈음의 대표 음을 쓴다", () => {
    check({ 規則: "규칙", 法則: "법칙", 医療: "의료", 基金: "기금", 昆虫: "곤충", 破壊: "파괴", 台本: "대본", 欠点: "결점" });
  });

  it("단어마다 음이 갈리는 글자", () => {
    check({
      音楽: "음악", 打楽器: "타악기", 楽観: "낙관", 計画: "계획", 映画: "영화", 交易: "교역", 容易: "용이",
      降伏: "항복", 降水: "강수", 復活: "부활", 往復: "왕복", 大便: "대변", 便利: "편리", 自転車: "자전거", 電車: "전차",
      嫌悪感: "혐오감", 悪化: "악화", 更新: "갱신", 変更: "변경", 率直: "솔직", 年賀状: "연하장", 敗北: "패배",
    });
  });

  it("두음법칙 — 단어 첫머리와 네 글자 단어의 가운데", () => {
    check({ 年金: "연금", 女子: "여자", 料理: "요리", 来年: "내년", 海外旅行: "해외여행", 日本料理: "일본요리", 匿名: "익명" });
    check({ 青年: "청년", 男女: "남녀", 有料: "유료", 一年生: "일년생", 未成年者: "미성년자", 不利益: "불이익" });
    // 한 글자는 단어가 아니라 글자의 음이다.
    check({ 年: "년", 女: "녀" });
  });

  it("률·렬은 모음과 ㄴ 받침 뒤에서만 율·열", () => {
    check({ 比率: "비율", 確率: "확률", 分裂: "분열", 行列: "행렬", 規律: "규율", 法律: "법률" });
  });

  it("不은 ㄷ·ㅈ 앞에서만 부", () => {
    check({ 不規則: "불규칙", 不可欠: "불가결", 不足: "부족", 不動産: "부동산", 不条理: "부조리", 不偏不党: "불편부당" });
  });

  it("가나가 섞이면 없다", () => {
    expect(getKoreanReadingForWord("食べる")).toBeNull();
  });

  it("사전의 한자 단어 전부 — 글자 수가 맞고 첫머리에 ㄹ이 남지 않는다", () => {
    for (const { word } of dictionary as unknown as { word: string }[]) {
      const sound = getKoreanReadingForWord(word);
      if (!sound) continue;
      const length = [...word].length;
      if (sound.length !== length || !/^[가-힣]+$/.test(sound) || (length > 1 && /^[라-맇]/.test(sound))) {
        throw new Error(`${word} → ${sound}`);
      }
    }
  });
});
