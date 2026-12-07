import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_SETTINGS, sanitizeSettings, type AppSettings } from "../lib/appSettings";

// 설정(`/settings`) — 강조색·글꼴·단어장 복습 기준. persist 키 `app-settings`, **백업에 담는다**
// (기기가 아니라 사람을 따라가는 취향·학습 방식이다 — 화면 모드 `appearance`와 다른 판단).
// 백업 파일에서도 돌아오므로 merge에서 `sanitizeSettings`로 다시 검사한다.
//
// 화면에 입히는 건 App.tsx(`applyLook`)이고, 첫 페인트는 index.html이 `app-look` 캐시로 칠한다.
type SettingsState = AppSettings & {
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  reset: () => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set((s) => sanitizeSettings({ ...pickSettings(s), [key]: value })),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: "app-settings",
      partialize: (s) => pickSettings(s),
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings(persisted) }),
    }
  )
);

function pickSettings(s: AppSettings): AppSettings {
  return {
    primaryColor: s.primaryColor,
    koreanFont: s.koreanFont,
    japaneseFont: s.japaneseFont,
    matureDays: s.matureDays,
    graduationReviews: s.graduationReviews,
  };
}

/** React 밖(store 액션)에서 지금 복습 기준을 읽는다. */
export function reviewRules(): { matureDays: number; graduationReviews: number } {
  const { matureDays, graduationReviews } = useSettings.getState();
  return { matureDays, graduationReviews };
}
