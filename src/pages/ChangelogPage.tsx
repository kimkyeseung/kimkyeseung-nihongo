import { useEffect } from "react";
import { Link } from "react-router-dom";
import { CHANGELOG, type ChangeKind } from "../data/changelog";
import { latestChangelogDate } from "../lib/changelog";
import { useChangelogSeen } from "../stores/pageStateStore";

const KIND_LABEL: Record<ChangeKind, { label: string; className: string }> = {
  new: { label: "새 기능", className: "bg-primary/15 text-primary" },
  improve: { label: "개선", className: "bg-info/15 text-info" },
  fix: { label: "고침", className: "bg-warning/25 text-gray-700" },
};

// "2026-11-20" → "11월 20일". 데이터의 날짜 문자열을 그대로 잘라 쓴다 — Date로 파싱하면 UTC로 읽혀
// 타임존에 따라 하루가 밀린다(studyCalendar와 같은 함정).
function dayLabel(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(m)}월 ${Number(d)}일`;
}

function monthKey(date: string): string {
  const [y, m] = date.split("-");
  return `${y}년 ${Number(m)}월`;
}

function ChangelogPage() {
  const markSeen = useChangelogSeen((s) => s.markSeen);
  // 열기만 하면 본 것으로 친다 — 끝까지 내려 읽었는지까지 따지면 「N」이 안 꺼지는 것처럼 보인다.
  useEffect(() => {
    const latest = latestChangelogDate(CHANGELOG);
    if (latest) markSeen(latest);
  }, [markSeen]);

  const months: { month: string; days: typeof CHANGELOG }[] = [];
  for (const day of CHANGELOG) {
    const month = monthKey(day.date);
    const last = months[months.length - 1];
    if (last?.month === month) last.days.push(day);
    else months.push({ month, days: [day] });
  }

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Link to="/settings" className="text-info">
        ← 설정으로 돌아가기
      </Link>

      <h2 className="mt-4 text-xl text-primary">업데이트 내역</h2>
      <p className="mt-1 text-sm text-gray-400">새로 생긴 기능과 고친 것들을 날짜순으로 모았어요.</p>

      {months.map(({ month, days }) => (
        <section key={month} className="mt-6">
          <h3 className="text-sm font-bold text-gray-500">{month}</h3>
          <ol className="mt-2 flex flex-col gap-3">
            {days.map((day) => (
              <li key={day.date} className="rounded-2xl border-2 border-gray-100 bg-white p-3">
                <p className="text-sm font-bold text-gray-700">{dayLabel(day.date)}</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {day.items.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                      <span
                        className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs ${KIND_LABEL[item.kind].className}`}
                      >
                        {KIND_LABEL[item.kind].label}
                      </span>
                      <span className="font-mixed">{item.text}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default ChangelogPage;
