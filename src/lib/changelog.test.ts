import { describe, expect, it } from "vitest";
import { CHANGELOG, type ChangelogDay } from "../data/changelog";
import { hasUnseenUpdate, latestChangelogDate, latestNewFeatureDate } from "./changelog";

const log: ChangelogDay[] = [
  { date: "2026-11-20", items: [{ kind: "fix", text: "고침" }] },
  { date: "2026-11-11", items: [{ kind: "new", text: "새것" }] },
  { date: "2026-10-01", items: [{ kind: "new", text: "옛것" }] },
];

describe("latestChangelogDate / latestNewFeatureDate", () => {
  it("고침만 있는 날은 N의 근거가 아니다", () => {
    expect(latestChangelogDate(log)).toBe("2026-11-20");
    expect(latestNewFeatureDate(log)).toBe("2026-11-11");
  });

  it("빈 내역이면 null", () => {
    expect(latestChangelogDate([])).toBeNull();
    expect(latestNewFeatureDate([])).toBeNull();
  });
});

describe("hasUnseenUpdate", () => {
  const latestNewDate = "2026-11-11";
  const todayKey = "2026-11-13";

  it("처음 온 사람(XP 0)에게는 띄우지 않는다", () => {
    expect(hasUnseenUpdate({ seenDate: null, latestNewDate, hasStudied: false, todayKey })).toBe(false);
  });

  it("한 번도 안 열어 본 기존 사용자에게는 띄운다", () => {
    expect(hasUnseenUpdate({ seenDate: null, latestNewDate, hasStudied: true, todayKey })).toBe(true);
  });

  it("열어 본 뒤로 새 기능이 없으면 띄우지 않는다 — 그 뒤의 고침만으로는 안 뜬다", () => {
    expect(hasUnseenUpdate({ seenDate: "2026-11-11", latestNewDate, hasStudied: true, todayKey })).toBe(false);
    expect(hasUnseenUpdate({ seenDate: "2026-11-20", latestNewDate, hasStudied: true, todayKey })).toBe(false);
  });

  it("본 날짜보다 새 기능이 뒤면 띄운다", () => {
    expect(hasUnseenUpdate({ seenDate: "2026-10-01", latestNewDate, hasStudied: true, todayKey })).toBe(true);
  });
});

describe("hasUnseenUpdate — 일주일 기한", () => {
  const base = { seenDate: null, latestNewDate: "2026-11-11", hasStudied: true };

  it("생긴 날부터 6일째까지 띄우고 7일째부터는 안 봤어도 끈다", () => {
    expect(hasUnseenUpdate({ ...base, todayKey: "2026-11-11" })).toBe(true);
    expect(hasUnseenUpdate({ ...base, todayKey: "2026-11-17" })).toBe(true);
    expect(hasUnseenUpdate({ ...base, todayKey: "2026-11-18" })).toBe(false);
  });

  it("달·해가 바뀌어도 날 수를 바르게 센다", () => {
    const yearEnd = { ...base, latestNewDate: "2026-12-28" };
    expect(hasUnseenUpdate({ ...yearEnd, todayKey: "2027-01-03" })).toBe(true);
    expect(hasUnseenUpdate({ ...yearEnd, todayKey: "2027-01-04" })).toBe(false);
  });
});

describe("CHANGELOG 데이터", () => {
  it("날짜가 YYYY-MM-DD이고 최신순이며 겹치지 않는다 — 문자열 비교가 날짜 비교가 되려면", () => {
    const dates = CHANGELOG.map((d) => d.date);
    for (const date of dates) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it("빈 날이 없다", () => {
    for (const day of CHANGELOG) expect(day.items.length).toBeGreaterThan(0);
  });
});
