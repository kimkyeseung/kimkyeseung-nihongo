// 한자 단어의 한국 한자음(規則 → 규칙). 순수 함수만 둔다 — 글자의 음은 부르는 쪽이 넘긴다(kanji.ts).
// 예전엔 KANJIDIC2의 첫 음을 그냥 이어 붙여 規則이 「규즉」, 医療가 「예료」로 나왔다. 그 배열 순서는
// "가장 흔한 음" 순이 아니다. 지금은 훈음 데이터의 대표 음에 한글 맞춤법 규칙을 적용하고, 단어마다 음이 갈리는
// 글자(楽 락/악, 画 화/획…)는 아래 목록으로 정한다.

/** 훈음의 첫 음과 단어에서 흔히 쓰는 음이 다른 글자. */
const DEFAULT_SOUND: Record<string, string> = { 率: "률" };

/** 단어(또는 단어의 일부)의 음. 긴 것이 이긴다. 적힌 그대로 쓰고 아래 규칙을 다시 적용하지 않는다. */
const WORD_SOUNDS: Record<string, string> = {
  // 楽 — 음악이면 악, 즐거움이면 락(기본)
  音楽: "음악", 楽譜: "악보", 楽器: "악기", 雅楽: "아악", 楽屋: "악옥", 楽曲: "악곡", 楽章: "악장", 楽隊: "악대",
  楽団: "악단", 弦楽: "현악", 器楽: "기악", 交響楽: "교향악", 室内楽: "실내악", 神楽: "신악", 声楽: "성악",
  能楽: "능악", 舞楽: "무악", 文楽: "문악", 邦楽: "방악", 洋楽: "양악",
  // 画 — 그림이면 화(기본), 긋다·꾀하다면 획
  企画: "기획", 計画: "계획", 区画: "구획", 参画: "참획", 字画: "자획", 画期: "획기", 画一: "획일", 画数: "획수",
  // 悪 — 미워하다·불쾌하다면 오
  憎悪: "증오", 嫌悪: "혐오", 悪寒: "오한", 悪阻: "오조",
  // 率 — 거느리다·곧다면 솔
  軽率: "경솔", 統率: "통솔", 率直: "솔직", 率先: "솔선", 率土: "솔토",
  // 状 — 문서면 장
  賀状: "하장", 賞状: "상장", 表彰状: "표창장", 免状: "면장", 訴状: "소장", 令状: "영장", 礼状: "예장", 白状: "백장",
  // 降 — 항복이면 항
  降伏: "항복", 降参: "항참", 投降: "투항",
  // 更 — 다시면 갱
  更生: "갱생", 更新: "갱신", 更年期: "갱년기", 更衣: "갱의",
  // 復 — 다시면 부 / 省 — 덜다면 생 / 暴 — 사납다면 포 / 殺 — 덜다·빠르다면 쇄
  復活: "부활", 復興: "부흥", 省略: "생략", 省力: "생력", 暴虐: "포학", 横暴: "횡포", 相殺: "상쇄", 殺到: "쇄도",
  // 便 — 대소변이면 변
  大便: "대변", 小便: "소변", 便所: "변소", 便秘: "변비",
  // 車 — 사람이 끌거나 밟으면 거 / 易 — 바꾸다면 역 / 茶 — 마시는 차
  人力車: "인력거", 自転車: "자전거", 貿易: "무역", 交易: "교역",
  紅茶: "홍차", 緑茶: "녹차", 抹茶: "말차", 麦茶: "맥차",
  // 한두 단어에서만 다른 음
  敗北: "패배", 句読: "구두", 一切: "일체", 遊説: "유세", 人参: "인삼", 標識: "표지", 洞察: "통찰", 布施: "보시",
  滑稽: "골계", 拓本: "탁본", 台風: "태풍", 砂糖: "사탕", 亀裂: "균열", 欠伸: "흠신", 露見: "노현", 奈良: "나량",
  // 속음(활음조)
  許諾: "허락", 受諾: "수락", 内諾: "내락", 困難: "곤란", 喜怒哀楽: "희로애락", 十六: "십육",
  // 접두사·합성어라 가운데서도 두음법칙을 따르는 말(네 글자는 규칙으로 처리한다)
  低料金: "저요금", 不利益: "불이익", 無利子: "무이자", 総領事: "총영사", 鍋料理: "과요리", 厚生労働省: "후생노동성",
  // 네 글자지만 두 글자씩 나뉘지 않는 말(소리를 빌려 쓴 말 포함)
  未成年: "미성년", 亜米利加: "아미리가", 安母尼亜: "안모니아", 西比利亜: "서비리아",
};

const MAX_WORD = Math.max(...Object.keys(WORD_SOUNDS).map((w) => [...w].length));

const SYLLABLE_BASE = 0xac00;
const LEAD = { ㄴ: 2, ㄷ: 3, ㄹ: 5, ㅇ: 11, ㅈ: 12 };
const TAIL_ㄴ = 4;
/** ㅑ·ㅒ·ㅕ·ㅖ·ㅛ·ㅠ·ㅣ — 앞의 ㄴ·ㄹ이 떨어지는 모음. */
const Y_VOWELS = new Set([2, 3, 6, 7, 12, 17, 20]);
/** 모음이나 ㄴ 받침 뒤에서 율·열이 되는 음(비율·분열, 하지만 확률·행렬). */
const YUL_YEOL = new Map([["률", "율"], ["렬", "열"]]);

function split(syllable: string) {
  const code = syllable.charCodeAt(0) - SYLLABLE_BASE;
  return { lead: Math.floor(code / 588), vowel: Math.floor((code % 588) / 28), tail: code % 28 };
}

function withLead(syllable: string, lead: number): string {
  const code = syllable.charCodeAt(0) - SYLLABLE_BASE;
  return String.fromCharCode(SYLLABLE_BASE + lead * 588 + (code % 588));
}

/** 두음법칙 — 년 → 연, 로 → 노, 리 → 이. */
function initialSound(syllable: string): string {
  const { lead, vowel } = split(syllable);
  if ((lead === LEAD.ㄹ || lead === LEAD.ㄴ) && Y_VOWELS.has(vowel)) return withLead(syllable, LEAD.ㅇ);
  return lead === LEAD.ㄹ ? withLead(syllable, LEAD.ㄴ) : syllable;
}

/**
 * 단어의 한국 한자음. 음을 모르는 글자(가나·々 등)가 하나라도 있으면 null.
 * 한 글자는 단어가 아니라 글자의 음이라 두음법칙을 적용하지 않는다(年 → 년).
 */
export function koreanWordReading(word: string, soundOf: (char: string) => string | undefined): string | null {
  const chars = [...word];
  const sounds: string[] = [];
  for (const ch of chars) {
    const sound = DEFAULT_SOUND[ch] ?? soundOf(ch);
    if (!sound) return null;
    sounds.push(sound);
  }
  if (chars.length < 2) return sounds.join("");

  const fixed = new Set<number>();
  for (let i = 0; i < chars.length; i++) {
    for (let len = Math.min(MAX_WORD, chars.length - i); len >= 2; len--) {
      const known = WORD_SOUNDS[chars.slice(i, i + len).join("")];
      if (!known) continue;
      [...known].forEach((s, k) => {
        sounds[i + k] = s;
        fixed.add(i + k);
      });
      i += len - 1;
      break;
    }
  }

  for (let i = 0; i < chars.length; i++) {
    if (fixed.has(i)) continue;
    // 네 글자 단어는 거의 다 두 글자 + 두 글자다(海外旅行 → 해외여행).
    if (i === 0 || (chars.length === 4 && i === 2)) {
      sounds[i] = initialSound(sounds[i]);
    } else if (YUL_YEOL.has(sounds[i])) {
      const { tail } = split(sounds[i - 1]);
      if (tail === 0 || tail === TAIL_ㄴ) sounds[i] = YUL_YEOL.get(sounds[i])!;
    }
  }

  // 不 — ㄷ·ㅈ 앞에서는 부(부당·부족), 나머지는 불.
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== "不" || fixed.has(i)) continue;
    const next = i + 1 < chars.length ? split(sounds[i + 1]).lead : -1;
    sounds[i] = next === LEAD.ㄷ || next === LEAD.ㅈ ? "부" : "불";
  }
  return sounds.join("");
}
