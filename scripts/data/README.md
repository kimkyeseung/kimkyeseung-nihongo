# 데이터 소싱 파이프라인

일본어 사전/한자 학습 데이터를 공개 데이터셋에서 가공해 `src/data/`에 정적 JSON으로
내장하기 위한 스크립트. LLM이 사전적 사실(뜻/읽기/JLPT급수/한자 정보)을 지어내지
않도록, 이 데이터들은 전부 빌드 타임에 준비되고 앱은 조회만 한다.

## 사용법

```bash
bash scripts/data/download.sh   # 원본 데이터를 scripts/data/.cache/ 에 다운로드
bash scripts/data/build-all.sh  # .cache/ 를 가공해 src/data/*.json 생성
```

또는 개별 실행:

```bash
node scripts/data/build-dictionary.mjs
node scripts/data/build-kanji.mjs
node scripts/data/build-kanji-meanings.mjs   # build-dictionary.mjs·build-kanji.mjs 이후 (두 JSON 참조)
node scripts/data/build-kanjivg.mjs   # build-kanji.mjs 이후에 실행할 것 (kanji.json 참조)
node scripts/data/build-kanji-relations.mjs   # build-kanjivg.mjs 이후 (kanjivg.json + 원본 XML + kanjidic2-en.json 참조)
```

`scripts/data/.cache/`는 원본 다운로드 캐시로 용량이 크므로(약 190MB) git에 커밋하지
않는다(`.gitignore` 참고). `src/data/*.json`만 커밋 대상이다.

## 데이터 소스 및 라이선스

| 파일 | 소스 | 라이선스 |
|------|------|----------|
| `dictionary.json`, `pos-tags.json` | [Bluskyo/JMDict_Extended](https://github.com/Bluskyo/JMDict_Extended) (JMDict + JLPT 태그 + 후리가나 병합) | CC BY-SA (JMDict, EDRDG) |
| `dictionary.json`, `kana-words.json` (한국어 뜻) | [한국어 위키낱말사전](https://kaikki.org/kowiktionary/) (kaikki.org 가공본) | CC BY-SA 3.0 |
| `kanji.json` (음독/훈독/뜻/획수), `kanji-radicals.json` (부수의 뜻·한국 한자음·부수 번호) | [scriptin/jmdict-simplified](https://github.com/scriptin/jmdict-simplified)의 KANJIDIC2 JSON 변환본 | CC BY-SA (KANJIDIC2, EDRDG) |
| `kanji.json` (JLPT 급수) | [AnchorI/jlpt-kanji-dictionary](https://github.com/AnchorI/jlpt-kanji-dictionary) | MIT |
| `kanjivg.json` (획순 경로), `kanji-relations.json` (비슷한 한자·부품), `kanji-radicals.json` (부수의 자리·원래 글자·들어간 한자) | [KanjiVG](https://github.com/KanjiVG/kanjivg) | CC BY-SA 3.0 |

데이터 파일은 아니지만 「요즘 일본 소식」(`/news`)은 [위키백과 일본어판 「最近の出来事」](https://ja.wikipedia.org/wiki/Template:%E6%9C%80%E8%BF%91%E3%81%AE%E5%87%BA%E6%9D%A5%E4%BA%8B)(CC BY-SA 4.0)를
브라우저가 직접 받아 온다(`src/lib/japanNews.ts`) — 이 파이프라인을 거치지 않는다.

앱의 정보/설정 페이지와 README에 아래와 같은 출처 표기가 필요하다:

> 사전 데이터: JMDict/KANJIDIC (EDRDG, CC BY-SA) · 한국어 뜻: 한국어 위키낱말사전 (CC BY-SA) ·
> JLPT 태그: JMDict_Extended, AnchorI/jlpt-kanji-dictionary (MIT) · 획순: KanjiVG (CC BY-SA 3.0)

`download.sh`의 URL은 2026-09-15 기준 각 저장소의 특정 릴리즈 태그에 고정되어 있다.
최신 데이터로 갱신하려면 각 저장소의 최신 릴리즈 URL로 교체 후 재실행한다.

## 출력 스키마

### `dictionary.json` — JLPT 태그가 있는 단어 + 흔한 단어(JMDict `common`) + 조사(품사 `prt`) + `EXTRA_WORDS` (총 23,721개)

급수 단어 7,955개 + 급수 외 15,766개. 급수 외 단어는 `jlptLevel: null`이다(급수를 지어내지 않는다).

**급수는 `dictionaryRules.mjs`의 `assignJlptLevels`가 정한다.** 원본은 급수를 **표기 글자마다** 붙이는데(급수 목록의
글자를 그대로 대조한 것), 그래서 두 가지가 틀려 있었다. ① 보통 가나로 쓰는 단어(JMDict `uk` — 貴方·沢山·段々)는 한자
표기에 엉뚱한 급수(대개 N1)가 붙어 있어서, 한자 표기를 먼저 보던 예전 빌드는 あなた·たくさん을 N1로 냈다(230개).
지금은 가나 표기 급수를 보고, 둘 다 있으면 쉬운 쪽을 쓴다. ② 같은 가나를 가진 다른 단어도 그 급수를 받는다
(「だんだん」 N5 → 산인 사투리 だんだん도 N5, 「どう」 → 堂·動도 N5). 가나 표기 급수는 그 가나로 **실제로 쓰는** 흔한
단어(가나 단어 또는 `uk`)가 가져가고, 나머지는 급수 없음이 된다. 그래서 급수 단어가 8,405개에서 줄었다. 항목 자체는
빼지 않는다(단어장에 담긴 id가 깨지지 않게). 사례별 근거는 `dictionaryRules.test.ts`.
`EXTRA_WORDS`는 common 표시도 없지만 실어야 하는 일상어 목록이다(しょっぱい 등 — `build-dictionary.mjs` 참고).

```ts
interface WordEntry {
  id: string;
  word: string;        // 표제어 (한자 표기 우선, 없으면 가나)
  reading: string;      // 히라가나 읽기
  jlptLevel: "N5" | "N4" | "N3" | "N2" | "N1" | null; // null = 급수 외(흔한 단어)
  common: boolean;
  furigana: { ruby: string; rt: string }[] | null;
  pos: string[];        // 대표 품사 코드 (pos-tags.json에서 설명 조회)
  meaning: string;      // 대표 뜻 (목록 표시용)
  koreanMeaning?: string[]; // 한국어 뜻풀이. **없을 수 있다** (아래 주석 참고)
  usuallyKana?: true;   // JMDict `uk` — 표기는 한자인데 실제로는 가나로 쓰는 단어 (아래 주석 참고)
  senses: { pos: string[]; glosses: string[] }[]; // 전체 의미 (상세 페이지용)
}
```

**`koreanMeaning`은 급수 단어의 약 50%(4,000/7,955)에만 있다**(급수 외는 2,447/15,766). 화면에서는 반드시
`displayMeaning()`을 거쳐 없으면 영어로 폴백해야 한다. 어느 항목에 붙일지는 `dictionaryRules.mjs`의
`assignKoreanMeanings`가 정한다:

- **한자 표기가 정확히 같은 표제어**의 뜻은 그대로 싣는다.
- **가나 표제어**(だんだん)의 뜻은 그 가나로 실제로 쓰는 항목(가나 단어, `uk` 단어)에만, **위키 품사가 맞는 것만**
  붙인다 — だんだん 표제어의 부사 뜻(점점)은 段々에, 감탄사 뜻(고맙다)은 사투리 だんだん에 간다. 동음이의어를 막으려고
  같은 읽기·같은 품사의 한자 단어가 있으면(掬う ↔ 救う) `uk` 단어는 받지 않고, `uk` 단어 둘이 겹쳐도(側 ↔ 蕎麦) 받지
  않으며, 다른 항목이 한자 표기로 가진 뜻(かり의 「사냥」 = 狩り)도 가져오지 않는다.
- **`uk`가 아닌 한자 단어에는 읽기로 매칭하지 않는다.** 원본에 한자 표기와 읽기를 잇는 정보가 거의 없어서, 읽기로
  이었더니 표본 19개 중 5개가 오답이었다(下吏(かり) → "사냥", 協会(きょうかい) → "교회", 宝器(ほうき) → "빗자루").
- 「어간의 하나」 「음독의 하나」 「가나 중에서 た행의 4번째 문자」 「상용한자 표내음훈」처럼 **뜻이 아니라 글자 설명인 줄은 버린다.**
- 순서는 **JMDict 뜻 순서**를 따른다(첫 뜻의 품사에 맞는 뜻이 앞 — 段々은 「점점 / 계단, 층계」, 多分은 「대개, 아마」가 앞).
- 마지막으로 **손으로 바로잡는 목록**(`koreanMeaningFixes.mjs`, `applyKoreanMeaningFixes`)을 적용한다 — **직접 정리한
  자료**다(2026-12-18, 사용자 결정). 원본이 대표 뜻을 빠뜨린 기초 단어(でも에 접속사 「하지만」이 없고 조사 「~라도」뿐,
  できる에 「할 수 있다」가 없음)와, 위키가 한자 표기 하나에 모든 읽기의 뜻을 실어서 다른 단어의 뜻이 대표로 뜬 단어
  (米(メートル) → 「쌀」, 先(さっき) → 「목적지」, 為る(する) → 「되다」)를 고친다. 손으로 쓴 뜻은 `add`뿐이고, `lead`·`drop`은
  원본 뜻을 원문 그대로 가리켜 순서만 바꾸거나 뺀다 — 가리킨 글이 원본에 없으면 빌드가 멈춘다. **급수 단어(N5~N1)
  중 대표 뜻 칸이 틀렸거나 다른 단어의 뜻이 섞인 단어만**(109개) 넣는다. 급수 외 단어는 짝이 된 급수 단어의 뜻을 빼기만 한다(米(べい)의 「쌀」). 한국어 뜻이 없는
  단어를 채우는 통로가 아니다.

**`usuallyKana`는 첫 번째 뜻에 `uk`가 붙었을 때만** `true`다(표기가 이미 가나면 아예 안 붙는다).
문장을 단어로 쪼갤 때 **읽기로도 찾을지** 판단하는 데만 쓴다 — 이게 없으면 「〜のため」의
ため(사전 표제어는 `為`)가 안 잡히고, 그렇다고 모든 읽기를 색인에 넣으면 활용 어미가 엉뚱한
명사로 잡힌다. "하나라도 `uk`면"으로 판정하면 안 되는 이유(島)까지 CLAUDE.md의
"문장 속 단어 클릭" 절에 적어뒀다.

### `kanji.json` — JLPT 급수가 확인된 상용/JLPT 한자 (총 2,135자)

```ts
interface KanjiEntry {
  kanji: string;
  jlptLevel: "N5" | "N4" | "N3" | "N2" | "N1";
  strokeCount: number | null;
  grade: number | null;       // 일본 학년별 배정 학년 (해당 시)
  frequency: number | null;   // 사용 빈도 순위 (낮을수록 흔함)
  onyomi: string[];
  kunyomi: string[];
  koreanReading: string[];    // 한글 표기 한자음 (KANJIDIC2 korean_h, 예: "수")
  meaning: string[];          // 영문 뜻
}
```

### `kanjivg.json` — 한자별 획순 SVG path 데이터

```ts
type KanjiVgData = Record<string, string[]>; // 한자 -> path d 문자열 배열 (필순 그대로)
```

모든 path는 KanjiVG 표준 캔버스 `viewBox="0 0 109 109"` 기준이다. 프론트엔드에서
`<path d={d} />`를 배열 순서대로(또는 stroke-dasharray 애니메이션으로 하나씩) 그리면
필순 애니메이션을 구현할 수 있다.

### `kanji-ko-meanings.json` — 한자 검색용 한국어 뜻

`{ "国": ["나라", "고국", "고향"], ... }`. KANJIDIC2에는 한국어 뜻이 없어서(한자음 `korean_h`뿐) `build-kanji-meanings.mjs`가
`dictionary.json`에서 **그 한자 한 글자로 된 단어(国 くに)와 한자 하나 + 오쿠리가나 단어(食べる)**의 한국어 뜻풀이를 모은다
(흔한 단어 → 낮은 급수 순, 단어당 뜻 2개, 한자당 6토막, 8자 이하). 출처는 `dictionary.json`의 한국어 뜻과 같다(한국어 위키낱말사전).
2,135자 중 824자에만 있다. 단어의 뜻이지 한자의 훈(訓)이 아니라서 **검색에만 쓰고 화면에 "한자의 뜻"으로 보여주지 않는다.**

### `kanji-hun.json` — 한자 훈음 (손으로 쓴 데이터, N5~N1 전부)

`{ "水": { "hun": [["물", "수"]] }, "娘": { "hun": [["아가씨", "낭"]], "ja": "딸" } }`. **이 파이프라인 밖의 손 데이터다**
(`curriculum.json`과 같은 취급 — `build-all.sh`로 만들지 않는다). `kanji.json`에 섞지 않고 `src/lib/kanji.ts`가 불러올 때
`koreanMeaning`으로 붙인다(빌드를 다시 돌려도 사라지지 않게). 훈음은 한국 한자 교육의 관례(관형형 훈 + 음)를 따랐고,
`ja`는 일본어에서 주로 쓰는 뜻이 한국 훈과 다를 때만 붙인 짧은 메모다(町 → 동네·시가지). 음은 KANJIDIC2 `korean_h`와
맞춰 보고(신자체가 다른 글자를 합친 台·楽·予·担·胆·唇·斉와 KANJIDIC2 오기인 壊만 예외 — `src/lib/kanjiHun.test.ts`), 훈은 한국어 위키낱말사전(CC BY-SA)의
한자 항목(`{{한자풀이|훈=…|음=…}}`)과 대조했다.

### `kanji-relations.json` — 비슷하게 생긴 한자 · 부품 관계

```ts
// 한 글자씩 이어 붙인 문자열. 빈 칸은 키가 없다.
type KanjiRelations = Record<string, { s?: string; p?: string; u?: string }>;
// s = 비슷하게 생긴 한자(최대 6), p = 이 한자에 들어 있는 한자(최대 6),
// u = 이 한자가 들어간 한자(쉬운 급수·흔한 순 최대 12)
```

`build-kanji-relations.mjs`가 KanjiVG 원본 XML의 부품 구조(`kvg:element`·`kvg:position`)와
`kanjivg.json`의 획 모양으로 계산한다(LLM 아님). 부품은 2획 이상이고 `kanji.json`에 있는 글자만
센다(亻·冂처럼 혼자 쓰지 않는 부품은 빠진다). `p`·`u`는 **한 단계만** 본다 — 読에는 言·売만 있고 売 안의 士는
없다(끝까지 내려가면 口·日 같은 기본 한자가 거의 모든 글자의 부품이 됐다). 비슷한 한자는 끝까지 내려간 부품으로 계산한다. 규칙으로 못 잡는 쌍(別/列)은 스크립트의 `EXTRA_SIMILAR`에 직접 적는다. 비슷함의 기준값은 스크립트 머리 주석에 있고,
고정하는 쌍은 `src/lib/kanjiRelations.test.ts`에 있다.
`p`에는 아래 부수(亻·艹…)도 들어간다 — 부수 상세로 열린다.

### `kanji-radicals.json` — 부수 (64개)

```ts
type KanjiRadicals = Record<string, {
  o?: string;     // 원래 글자(亻 → 人). 강희 부수 번호가 같을 때만
  n?: number;     // 강희 부수 번호(KANJIDIC2)
  pos?: string;   // KanjiVG 자리(left·top·nyo…) — 가장 자주 놓이는 곳
  m?: string[];   // 이 모양의 뜻(KANJIDIC2, 영어)
  om?: string[];  // 원래 글자의 뜻
  k?: string;     // 한국 한자음(이 모양, 없으면 원래 글자)
  u: string;      // 이 부수가 바로 밑 부품으로 들어간 앱 한자 전부(쉬운 급수·흔한 순)
}>;
```

같은 `build-kanji-relations.mjs`가 만든다. 부수로 치는 조건: `kanji.json`에 없고, 앱 한자 3자 이상의 바로 밑
부품이며, KanjiVG가 2번 이상 `kvg:radical`로 표시했고, 가나가 아니다(소리 부품 侖·莫, 가나 모양 マ·つ가
걸러진다). 원래 글자는 `kvg:original`을 쓰되 KANJIDIC2 부수 번호가 다르면 버린다(儿/八).

### `kana-words.json` — 오십음도 글자별 대표 단어 (104자)

```ts
type KanaWords = Record<
  string, // 히라가나 (요음은 "きゃ"처럼 두 글자)
  {
    hiragana: KanaWord[]; // 그 히라가나로 시작하는 단어 (최대 5개, 좋은 순)
    katakana: KanaWord[]; // 그 가타카나로 시작하는 외래어(가타카나로만 쓰는 단어, 최대 5개)
  }
>;
interface KanaWord { id: string; word: string; reading: string; meaning: string; }
```

`dictionary.json`에서 뽑아온다(별도 원본 없음). 오십음도 페이지가 7.7MB짜리 사전 청크를
통째로 끌어오지 않도록 미리 작은 파일로 떠두는 것이 목적이다. 후보 정렬은
"흔히 쓰는 단어 > 명사 > 낮은 JLPT 급수 > 짧은 읽기" 순이고 같은 표기는 한 번만 담는다. 급수 단어만 쓰고,
보통 가나로 쓰는 단어(沢山·駄目 — `usuallyKana`)는 고르지 않는다(이 화면은 한자 표기로 그린다).
한 글자짜리 칸은 뒤에 작은 가나가 오는 단어를 제외한다(り의 예시로 りょこう가 뽑히면 안 되므로).
자동 선정이 어색한 소수의 글자는 `build-kana-words.mjs`의 `OVERRIDES`에 첫 단어의 id를
지정한다(나머지 자리는 그대로 자동). ん은 그 글자로 시작하는 단어가 없어 `match: "contains"`로
ん이 들어간 단어에서 고른다. 8자(ぢ·づ 등)는 사전에 후보가 없어 양쪽 다 빈 배열이며,
그 경우 UI에서 대표 단어 칸을 아예 그리지 않는다.

### `kana-homophones.json` — 발음 게임 채점용 동음어

```ts
type KanaHomophones = Record<string, string[]>; // 히라가나 키 → 읽기가 정확히 그 글자인 표기
```

`build-kana-words.mjs`가 `kana-words.json`과 함께 만든다. 음성 인식기는 "か" 한 글자를
蚊·課처럼 한자로 받아 적는 일이 흔해서, 그 표기의 읽기가 목표 글자와 같은지 알아야 채점할 수
있다. 사전의 읽기(가타카나 읽기는 히라가나로 바꿔서)가 키와 정확히 같은 항목의 표기만,
글자당 최대 60개 싣는다. 가나뿐인 표기는 뺀다(채점 쪽에서 읽기 그대로 비교한다). **급수와 상관없이 사전 전체에서**
고른다 — 급수 단어만 보던 때는 医·胃 같은 한 글자 단어가 원본의 엉뚱한 급수 덕에 들어와 있었고, 급수를 바로잡자
い의 동음어가 20개에서 2개로 줄었다.
해당하는 표기가 없는 글자는 키 자체가 없다.

### `pos-tags.json`

`dictionary.json`에 실제로 등장하는 품사 코드만 담은 `{ code: "영문 설명" }` 맵.

## 이 파이프라인이 만들지 않는 데이터

`src/data/curriculum.json`(JLPT N5~N1 + Pre-N5 커리큘럼)은 **손으로 만든 데이터**다.
공개 데이터셋에서 뽑아오는 것이 아니라 `download.sh`/`build-all.sh`와 무관하니,
여기 스크립트로 다시 만들려 하지 말 것. 급수별 목표치·단원 구성·문법 포인트가 들어 있고
참고한 곳은 파일 안 `meta.sources`에 적혀 있다(JLPT 공식 급수 기준 요약, jlptsensei,
migaku). 단어/한자 목표치는 **JLPT가 공식 발표하는 수치가 아니라 추정치**이며 문법 포인트도
각 급수의 핵심만 추린 것이라, 실제 시험 범위는 더 넓다.

원본에서 네 군데를 고쳐서 넣었다(깨진 예문 `毎日japanese勉強を勉強します。`, 今年의 읽기
`こんねん`, 〜つつ의 비문 `分かっていつつ`와 그 읽기). 같은 종류의 오류를
`src/lib/curriculumProgress.test.ts`가 데이터 전체에 대해 검사하므로, 커리큘럼을 갱신하면
`npm test`부터 돌려볼 것.

`src/data/level-test-bank.json`(레벨 진단·단원 점검 문제 은행 — 급수별 문법 35~45 · 독해 4 · 청해 5)도
**손으로 만든 데이터**다. 커리큘럼의 `grammarPoints` 문형을 바탕으로 문장을 새로 썼고, **JLPT 공식 문제가
아니며 기출·시판 문제집의 문장을 옮기지 않았다**(저작권 — 고칠 때도 남의 문장을 옮기지 말 것). 여기
스크립트와 무관하다. 모양·커리큘럼 패턴과의 급수 일치·N5/N4 패턴 커버리지는
`src/lib/levelTestBank.test.ts`가 검사한다.

오십음도 발음 게임의 **기기 안 발음 판정 모델**도 이 파이프라인 밖이다.
[prj-beatrice/japanese-hubert-base-phoneme-ctc-v3](https://huggingface.co/prj-beatrice/japanese-hubert-base-phoneme-ctc-v3)
(Apache-2.0)를 ONNX·fp16으로 변환해 Hugging Face에 따로 올려 두고, 사용자가 게임에서 받기 버튼을 누를 때만
내려받는다(`src/lib/kanaModel.ts`). 저장소에는 넣지 않는다(약 190MB).
