import type { ChangelogDay } from "../data/changelog";

/** 내역 전체의 가장 최근 날짜. `/changelog`를 열면 이 값을 "본 날짜"로 남긴다. */
export function latestChangelogDate(log: ChangelogDay[]): string | null {
  let latest: string | null = null;
  for (const day of log) if (latest === null || day.date > latest) latest = day.date;
  return latest;
}

/**
 * 「N」 표시를 띄울 근거가 되는 날짜 — **새 기능이 든 날** 중 가장 최근. 고침·개선만 있는 날까지
 * 빨간 표시를 띄우면 거의 매번 떠서 금세 아무도 안 본다.
 */
export function latestNewFeatureDate(log: ChangelogDay[]): string | null {
  let latest: string | null = null;
  for (const day of log) {
    if (!day.items.some((item) => item.kind === "new")) continue;
    if (latest === null || day.date > latest) latest = day.date;
  }
  return latest;
}

/** 새 기능이 생긴 날부터 며칠 동안 「N」을 띄울지. 생긴 날이 0일째라 7이면 일주일 뒤 같은 요일까지다. */
export const NEW_BADGE_DAYS = 7;

/** 두 `YYYY-MM-DD` 사이의 날 수. Date.UTC로 세면 타임존·서머타임과 상관없이 하루가 정확히 하루다. */
function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/**
 * 「N」을 띄울지. 날짜는 전부 `YYYY-MM-DD`라 문자열 비교가 곧 날짜 비교다.
 * - 새 기능이 생긴 지 `NEW_BADGE_DAYS`일이 지나면 안 봤어도 안 띄운다 — 오래된 소식이 계속 빨간 건 소음이다.
 * - 공부한 적 없는 사람(XP 0)에게는 안 띄운다 — 처음 온 사람에게 "새 소식"은 전부 새것이라 소음이다.
 * - 한 번도 안 열어 본 기존 사용자(`seenDate` 없음)에게는 띄운다.
 * `todayKey`는 인자로 받는다(`localDateKey()`) — 안에서 new Date()를 부르면 테스트할 수 없다.
 */
export function hasUnseenUpdate(input: {
  seenDate: string | null;
  latestNewDate: string | null;
  hasStudied: boolean;
  todayKey: string;
}): boolean {
  const { seenDate, latestNewDate, hasStudied, todayKey } = input;
  if (!hasStudied || latestNewDate === null) return false;
  if (daysBetween(latestNewDate, todayKey) >= NEW_BADGE_DAYS) return false;
  if (seenDate === null) return true;
  return latestNewDate > seenDate;
}
