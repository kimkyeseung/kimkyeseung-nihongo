// 요즘 일본 소식(`/news`) — 일본어 위키백과 대문의 「最近の出来事」를 받아 읽는다.
//
// 왜 신문사가 아니라 위키백과인가: 신문사 기사는 저작권이 있고 브라우저에서 바로 받을 수도 없다(CORS). 위키백과는 받을 수
// 있고 출처를 적으면 쓸 수 있다(CC BY-SA). 대신 **매일 갱신되지 않는다** — "오늘의 뉴스"라고 부르지 말 것.
//
// 남이 쓴 글이다: 화면에는 글자로만 그리고, 링크 주소는 문서 제목으로 여기서 만든다(원문의 주소를 쓰지 않는다).

const API = "https://ja.wikipedia.org/w/api.php";
const TEMPLATE = "Template:最近の出来事";

export type NewsItem = {
  /** 표시를 걷어낸 원문. 같은 소식을 가리키는 열쇠로도 쓴다. */
  text: string;
  /** 원문이 건 위키백과 문서 제목. */
  articles: string[];
};

export type NewsFeed = { items: NewsItem[]; updatedAt: string | null };

export function wikipediaUrl(title: string): string {
  return `https://ja.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

/** 출처 표기용 — 누가 썼는지는 위키백과의 편집 기록에 있다. */
export const NEWS_SOURCE_URL = wikipediaUrl(TEMPLATE);

const KANA = /[\u3041-\u3096\u30a1-\u30fa]/;
const MAX_ITEMS = 10;

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * 위키 문법 한 줄 → 글. **다 못 걷어낸 줄은 null**이다 — 모르는 틀을 그냥 지우면 말이 빠진 문장이 멀쩡한 소식처럼 뜬다
 * (`{{JPN}}が優勝` → 「が優勝」).
 */
export function parseNewsLine(line: string): NewsItem | null {
  const articles: string[] = [];
  const text = decodeEntities(
    line
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
      .replace(/\[\[(?:ファイル|画像|File|Image):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, "")
      // {{n|…}}는 위키뉴스 링크 표시라 글이 아니다.
      .replace(/\{\{\s*n\s*\|[^{}]*\}\}/gi, "")
      // {{仮リンク|보이는 말|en|…}} — 아직 문서가 없는 말. 보이는 말만 남긴다.
      .replace(/\{\{\s*仮リンク\s*\|([^{}|]+)(?:\|([^{}]*))?\}\}/g, (_, first: string, rest = "") => {
        const label = /(?:^|\|)\s*label\s*=\s*([^|]+)/.exec(rest as string)?.[1];
        return (label ?? first).trim();
      })
      .replace(/\[\[([^[\]|]+)(?:\|([^[\]]*))?\]\]/g, (_, target: string, label?: string) => {
        const title = target.replace(/^:/, "").split("#")[0].trim();
        // 이름공간이 붙은 링크(Category:·en:)는 문서가 아니다.
        if (title && !title.includes(":")) articles.push(title);
        return label ?? target;
      })
      .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1")
      .replace(/'{2,}/g, "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/?(?:small|span|b|i|nowiki)\b[^>]*>/gi, "")
      .replace(/[（(]\s*(?:画像|写真)\s*[)）]/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();

  if (/\[\[|\]\]|\{\{|\}\}|[<>|]/.test(text)) return null;
  if (text.length < 10 || text.length > 400 || !KANA.test(text)) return null;
  return { text, articles: [...new Set(articles)] };
}

/** 틀 원문 → 소식 목록. 편집 안내문에도 `*` 줄이 있어서 대문에 실리는 구간(`<onlyinclude>`)만 본다. */
export function parseNewsTemplate(wikitext: string): NewsItem[] {
  const lists = [...wikitext.matchAll(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/g)].map((m) =>
    m[1].split("\n").flatMap((line) => {
      const body = /^\*(?!\*)\s*(.+)$/.exec(line.trim())?.[1];
      const item = body ? parseNewsLine(body) : null;
      return item ? [item] : [];
    })
  );
  const best = lists.sort((a, b) => b.length - a.length)[0] ?? [];
  const seen = new Set<string>();
  return best.filter((i) => !seen.has(i.text) && seen.add(i.text)).slice(0, MAX_ITEMS);
}

type WikiPage = {
  title?: string;
  missing?: boolean;
  revisions?: { timestamp?: string; slots?: { main?: { content?: string } } }[];
};

async function queryWiki(params: Record<string, string>, signal: AbortSignal): Promise<WikiPage[]> {
  // origin=*는 로그인 없는 공개 요청이라는 뜻이다(쿠키가 안 간다).
  const search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params });
  const res = await fetch(`${API}?${search}`, { signal, credentials: "omit" });
  if (!res.ok) throw new Error(`위키백과 응답 ${res.status}`);
  const body = (await res.json()) as { query?: { pages?: WikiPage[] } };
  return body.query?.pages ?? [];
}

/** 아직 없는 문서(빨간 링크)를 뺀다. 확인에 실패하면 그대로 둔다 — 소식을 읽는 데는 지장이 없다. */
async function dropMissingArticles(items: NewsItem[], signal: AbortSignal): Promise<NewsItem[]> {
  const titles = [...new Set(items.flatMap((i) => i.articles))].slice(0, 50);
  if (titles.length === 0) return items;
  try {
    const pages = await queryWiki({ titles: titles.join("|") }, signal);
    const missing = new Set(pages.filter((p) => p.missing).map((p) => p.title));
    return items.map((i) => ({ ...i, articles: i.articles.filter((a) => !missing.has(a)) }));
  } catch {
    return items;
  }
}

export async function fetchJapanNews(): Promise<NewsFeed> {
  const signal = AbortSignal.timeout(15_000);
  const [page] = await queryWiki(
    { prop: "revisions", rvprop: "timestamp|content", rvslots: "main", titles: TEMPLATE },
    signal
  );
  const revision = page?.revisions?.[0];
  const items = parseNewsTemplate(revision?.slots?.main?.content ?? "");
  // 틀 모양이 바뀌면 조용히 빈 목록이 된다 — "소식 없음"이 아니라 못 읽은 것이다.
  if (items.length === 0) throw new Error("위키백과 소식을 읽지 못했습니다.");
  return { items: await dropMissingArticles(items, signal), updatedAt: revision?.timestamp ?? null };
}
