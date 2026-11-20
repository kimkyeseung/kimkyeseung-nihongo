import { CHANGELOG } from "../data/changelog";
import { hasUnseenUpdate, latestNewFeatureDate } from "../lib/changelog";
import { localDateKey } from "../lib/localDate";
import { useGamificationStore } from "../stores/gamificationStore";
import { useChangelogSeen } from "../stores/pageStateStore";

const LATEST_NEW_DATE = latestNewFeatureDate(CHANGELOG);

/** 아직 안 본 새 기능이 있는지 — 헤더 아이콘·대문·/about 링크의 「N」이 같은 판단을 쓴다. */
export function useUnseenUpdate(): boolean {
  const seenDate = useChangelogSeen((s) => s.seenDate);
  const hasStudied = useGamificationStore((s) => s.xp > 0);
  // 오늘 날짜는 렌더마다 읽는다 — 띄워 둔 채 일주일을 넘긴 탭은 다음 렌더에 꺼진다.
  return hasUnseenUpdate({ seenDate, latestNewDate: LATEST_NEW_DATE, hasStudied, todayKey: localDateKey() });
}
