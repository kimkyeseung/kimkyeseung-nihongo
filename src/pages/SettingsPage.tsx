import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import SegmentedTabs from "../components/SegmentedTabs";
import BackupCard from "../components/BackupCard";
import NewBadge from "../components/NewBadge";
import { useUnseenUpdate } from "../hooks/useUnseenUpdate";
import { useAppearance } from "../stores/pageStateStore";
import { useSettings } from "../stores/settingsStore";
import {
  DEFAULT_SETTINGS,
  GRADUATION_OPTIONS,
  JAPANESE_FONTS,
  KOREAN_FONTS,
  MATURE_DAY_OPTIONS,
  PRIMARY_COLORS,
  googleFontsHref,
  type FontPreset,
} from "../lib/appSettings";
import type { ThemePreference } from "../lib/theme";

// 설정(`/settings`). 헤더 ⚙️ 아이콘이 이 페이지다(예전 ⓘ 자리) — 정보(`/about`)·업데이트 내역은 이 아래 칸이다.
//
// **순서는 자주 바꾸는·중요한 것부터다**: 학습(복습 기준) → 화면(모드·색·글꼴) → 내 학습 데이터(백업) → 앱 정보.
// 예전엔 글꼴 카드 12개가 화면 두 장을 먹어서 모바일에서 2,500px였고, 가장 중요한 백업이 맨 아래였다.
// 그래서 글꼴은 "지금 글꼴" 한 줄로 접어 두고 누르면 그 자리에서 펼친다.
//
// 안 본 업데이트가 있으면 맨 위에 띠를 띄운다 — 헤더 ⚙️의 빨간 점이 이 페이지로 데려오는데, 업데이트 내역 줄은
// 맨 아래라 점과 목적지가 어긋났다.

const PREVIEW_LINK_ID = "settings-font-preview";

/**
 * 글꼴 고르기를 펼쳤을 때만 미리보기 글꼴 전부를 부른다(실제로 쓰는 글꼴은 App의 applyLook이 따로 부른다).
 * 미리보기 글자는 짧게 둔다 — Google Fonts는 쓰인 글자가 든 조각만 받는다.
 */
function usePreviewFonts(enabled: boolean) {
  useEffect(() => {
    if (!enabled || document.getElementById(PREVIEW_LINK_ID)) return;
    const link = document.createElement("link");
    link.id = PREVIEW_LINK_ID;
    link.rel = "stylesheet";
    link.href = googleFontsHref([...KOREAN_FONTS, ...JAPANESE_FONTS].map((f) => f.googleFamily));
    document.head.appendChild(link);
    return () => link.remove();
  }, [enabled]);
}

/** "한국어 글꼴 · 주아 ▾" 한 줄. 누르면 그 자리에서 여섯 칸을 펼친다. */
function FontPicker<Id extends string>({
  label,
  fonts,
  value,
  onChange,
  sample,
  open,
  onToggle,
}: {
  label: string;
  fonts: FontPreset<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  sample: string;
  open: boolean;
  onToggle: () => void;
}) {
  const current = fonts.find((f) => f.id === value) ?? fonts[0];
  return (
    <div className="rounded-2xl border-2 border-gray-100 bg-white">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="shrink-0 text-sm text-gray-500">{label}</span>
        <span className="min-w-0 flex-1 truncate text-right text-lg text-gray-800" style={{ fontFamily: `"${current.family}", system-ui` }}>
          {current.label}
        </span>
        <span className="text-gray-400">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2 border-t-2 border-gray-100 p-3 sm:grid-cols-2">
          {fonts.map((f) => {
            const active = f.id === value;
            return (
              <button
                key={f.id}
                role="radio"
                aria-checked={active}
                onClick={() => onChange(f.id)}
                className={`rounded-2xl border-2 bg-white px-4 py-2.5 text-left transition-colors ${
                  active ? "border-primary" : "border-gray-100"
                }`}
              >
                <span className="flex items-center gap-2 text-xs text-gray-400">
                  {active && <span className="text-primary">✓</span>}
                  <span className="text-gray-600">{f.label}</span>
                  {f.hint && <span>· {f.hint}</span>}
                </span>
                <span className="mt-1 block text-lg text-gray-800" style={{ fontFamily: `"${f.family}", system-ui` }}>
                  {sample}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="mt-8 scroll-mt-4 text-base text-gray-700">
      {children}
    </h3>
  );
}

function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-sm text-gray-500">{children}</p>;
}

function SettingsPage() {
  const [openFont, setOpenFont] = useState<"ko" | "ja" | null>(null);
  usePreviewFonts(openFont !== null);
  const unseenUpdate = useUnseenUpdate();
  const { hash } = useLocation();
  // react-router는 #주소로 스크롤해 주지 않는다. 백업 카드는 첫 화면 아래에 있다.
  useEffect(() => {
    if (hash === "#backup") document.getElementById("backup")?.scrollIntoView({ block: "start" });
  }, [hash]);
  const theme = useAppearance((s) => s.theme);
  const setTheme = useAppearance((s) => s.setTheme);
  const settings = useSettings();
  const isDefault =
    settings.primaryColor === DEFAULT_SETTINGS.primaryColor &&
    settings.koreanFont === DEFAULT_SETTINGS.koreanFont &&
    settings.japaneseFont === DEFAULT_SETTINGS.japaneseFont &&
    settings.matureDays === DEFAULT_SETTINGS.matureDays &&
    settings.graduationReviews === DEFAULT_SETTINGS.graduationReviews;
  const toggleFont = (which: "ko" | "ja") => setOpenFont((v) => (v === which ? null : which));

  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <h2 className="text-xl text-primary">⚙️ 설정</h2>

      {unseenUpdate && (
        <Link
          to="/changelog"
          className="mt-4 flex items-center gap-2 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-3 text-gray-700"
        >
          <span className="flex-1">
            📢 새 기능이 있어요 <NewBadge className="ml-1 align-middle" />
          </span>
          <span className="text-sm text-primary">업데이트 내역 ›</span>
        </Link>
      )}

      <SectionTitle>📚 학습</SectionTitle>
      <div className="mt-2 rounded-2xl border-2 border-gray-100 bg-white p-4">
        <p className="text-sm text-gray-700">외운 단어로 칠 복습 간격</p>
        <p className="mt-0.5 text-xs text-gray-400">
          "알아요"를 할수록 다음 복습까지 간격이 늘어나요. 이 간격을 넘으면 단어장 목록의 「✓ 외운 단어」 칸으로 접혀요.
        </p>
        <SegmentedTabs
          className="mt-2"
          fill
          options={MATURE_DAY_OPTIONS.map((d) => ({ key: String(d), label: `${d}일` }))}
          value={String(settings.matureDays)}
          onChange={(v) => settings.set("matureDays", Number(v))}
        />

        <p className="mt-5 text-sm text-gray-700">졸업까지 반복 횟수</p>
        <p className="mt-0.5 text-xs text-gray-400">
          외운 단어를 복습에서 이만큼 연달아 알면 졸업해서 목록·복습에서 빠져요. 「졸업한 단어」 칸에서 언제든 다시
          꺼낼 수 있어요.
        </p>
        <SegmentedTabs
          className="mt-2"
          fill
          options={GRADUATION_OPTIONS.map((n) => ({ key: String(n), label: n === 0 ? "안 함" : `${n}번` }))}
          value={String(settings.graduationReviews)}
          onChange={(v) => settings.set("graduationReviews", Number(v))}
        />
        <p className="mt-3 text-xs text-gray-400">
          간격을 바꾸면 「외운 단어」 칸은 바로 바뀌고, 졸업은 다음 복습부터 새 횟수로 세요. 이미 졸업한 단어는 그대로
          졸업한 칸에 남아요.
        </p>
      </div>

      <SectionTitle>🎨 화면</SectionTitle>
      <SubLabel>화면 모드</SubLabel>
      <SegmentedTabs<ThemePreference>
        className="mt-2"
        fill
        options={[
          { key: "system", label: "기기 설정" },
          { key: "light", label: "☀️ 밝게" },
          { key: "dark", label: "🌙 어둡게" },
        ]}
        value={theme}
        onChange={setTheme}
      />

      <SubLabel>강조색</SubLabel>
      <div role="radiogroup" aria-label="강조색" className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {PRIMARY_COLORS.map((c) => {
          const active = c.id === settings.primaryColor;
          return (
            <button
              key={c.id}
              role="radio"
              aria-checked={active}
              onClick={() => settings.set("primaryColor", c.id)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 bg-white py-3 text-sm ${
                active ? "border-gray-400 text-gray-700" : "border-gray-100 text-gray-500"
              }`}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full text-base text-white"
                style={{ backgroundColor: c.color, boxShadow: `0 3px 0 0 ${c.dark}` }}
                aria-hidden
              >
                {active ? "✓" : ""}
              </span>
              {c.label}
            </button>
          );
        })}
      </div>
      {/* 고른 색이 실제 버튼에서 어떻게 보이는지 — 강조색은 버튼·진도 막대·글자 강조에 두루 쓰인다. */}
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-gray-50 px-4 py-3">
        <span
          className="btn-press rounded-2xl bg-primary px-4 py-2 text-sm text-white"
          style={{ ["--btn-shadow" as string]: "var(--color-primary-dark)" }}
        >
          알아요
        </span>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm text-primary">N5</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full w-2/3 rounded-full bg-primary" />
        </div>
      </div>

      <SubLabel>글꼴</SubLabel>
      <div className="mt-2 flex flex-col gap-2">
        <FontPicker
          label="한국어"
          fonts={KOREAN_FONTS}
          value={settings.koreanFont}
          onChange={(id) => settings.set("koreanFont", id)}
          sample="오늘도 일본어 한 걸음"
          open={openFont === "ko"}
          onToggle={() => toggleFont("ko")}
        />
        <FontPicker
          label="일본어"
          fonts={JAPANESE_FONTS}
          value={settings.japaneseFont}
          onChange={(id) => settings.set("japaneseFont", id)}
          sample="毎日日本語を勉強します"
          open={openFont === "ja"}
          onToggle={() => toggleFont("ja")}
        />
      </div>
      {openFont === "ja" && (
        <p className="mt-2 px-1 text-xs text-gray-400">
          한자 획 모양(はね·とめ)까지 보고 싶으면 교과서체(Klee One)가 좋아요. 한자 획순 애니메이션은 글꼴이 아니라
          획 데이터로 그려서 바뀌지 않아요.
        </p>
      )}

      <button
        onClick={settings.reset}
        disabled={isDefault}
        className="mt-6 w-full rounded-2xl border-2 border-gray-100 bg-white py-3 text-sm text-gray-500 disabled:opacity-40"
      >
        학습·화면 설정을 기본값으로 되돌리기
      </button>

      {/* 서버가 없는 앱이라 학습 데이터를 지킬 방법이 이것뿐이다. 대문(기록 없는 사람)·/memory가 `#backup`으로 바로 온다. */}
      <SectionTitle id="backup">💾 내 학습 데이터</SectionTitle>
      <BackupCard />
      <p className="mt-2 px-1 text-xs text-gray-400">위 설정도 백업에 같이 담겨요(화면 모드는 기기마다 따로예요).</p>

      <SectionTitle>ℹ️ 앱 정보</SectionTitle>
      <div className="mt-2 flex flex-col overflow-hidden rounded-2xl border-2 border-gray-100 bg-white">
        <Link to="/about" className="flex items-center gap-2 px-4 py-3 text-gray-700 hover:bg-gray-50">
          <span className="flex-1">정보 · 데이터 출처 · 앱 둘러보기</span>
          <span className="text-gray-300">›</span>
        </Link>
        <Link
          to="/changelog"
          className="flex items-center gap-2 border-t-2 border-gray-100 px-4 py-3 text-gray-700 hover:bg-gray-50"
        >
          <span className="flex-1">
            📢 업데이트 내역{unseenUpdate && <NewBadge className="ml-1 align-middle" />}
          </span>
          <span className="text-gray-300">›</span>
        </Link>
        <Link
          to="/privacy"
          className="flex items-center gap-2 border-t-2 border-gray-100 px-4 py-3 text-gray-700 hover:bg-gray-50"
        >
          <span className="flex-1">🔒 개인정보 처리방침</span>
          <span className="text-gray-300">›</span>
        </Link>
      </div>
    </div>
  );
}

export default SettingsPage;
