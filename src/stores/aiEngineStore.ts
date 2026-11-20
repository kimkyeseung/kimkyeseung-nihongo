import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_GEMMA_MODEL, findGemmaModel, type GemmaModelId, type GemmaModelSpec } from "../lib/gemmaModel";

/**
 * 생성형 기능(회화·작문·선생님)이 어떤 엔진을 쓸지.
 * - `prompt-api`: Chrome 내장 온디바이스 모델 (기본값, 추가 다운로드 없음)
 * - `gemma4`: 직접 내려받은 Gemma 4를 WebGPU(LiteRT-LM)에서 실행 — 어느 크기인지는 `gemmaModel`
 */
export type AiEngine = "prompt-api" | "gemma4";

interface AiEngineState {
  engine: AiEngine;
  /** 직접 실행 엔진이 쓸 모델(gemmaModel.ts의 GEMMA_MODELS). 받기·삭제도 이 모델을 대상으로 한다. */
  gemmaModel: GemmaModelId;
  setEngine: (engine: AiEngine) => void;
  setGemmaModel: (id: GemmaModelId) => void;
}

/**
 * 기기마다 다른 설정이라 백업에 담지 않는다(backup.ts의 BACKUP_LOCAL_KEYS 밖).
 * 옛 저장값에는 `gemmaModel`이 없는데, persist의 얕은 병합이 초기값(기본 모델)을 남긴다.
 */
export const useAiEngineStore = create<AiEngineState>()(
  persist(
    (set) => ({
      // 기본값은 항상 Prompt API다 — Gemma는 사용자가 2GB를 직접 받아야만 쓸 수 있으므로
      // 저장된 설정이 gemma4라도 모델이 실제로 있는지는 쓰는 쪽에서 확인해야 한다.
      engine: "prompt-api",
      gemmaModel: DEFAULT_GEMMA_MODEL.id,
      setEngine: (engine) => set({ engine }),
      setGemmaModel: (id) => set({ gemmaModel: findGemmaModel(id).id }),
    }),
    { name: "ai-engine" }
  )
);

/** 지금 고른 모델. 저장값이 목록에 없으면 기본 모델이다(React 밖에서도 쓴다). */
export function selectedGemmaModel(): GemmaModelSpec {
  return findGemmaModel(useAiEngineStore.getState().gemmaModel);
}

export function useSelectedGemmaModel(): GemmaModelSpec {
  return findGemmaModel(useAiEngineStore((s) => s.gemmaModel));
}
