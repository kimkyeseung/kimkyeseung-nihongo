import { describe, expect, it } from "vitest";
import { claimChunkReload, isChunkLoadError } from "./chunkError";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("isChunkLoadError", () => {
  it("브라우저별 청크 실패 문구를 알아본다", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://x/assets/KanjiPage-BWTIO2RD.js",
        ),
      ),
    ).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
  });

  it("평범한 오류는 청크 오류가 아니다", () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError({ status: 404 })).toBe(false);
  });
});

describe("claimChunkReload", () => {
  it("처음엔 허락하고, 30초 안에 또 실패하면 막는다", () => {
    const s = memoryStorage();
    expect(claimChunkReload(1_000_000, s)).toBe(true);
    expect(claimChunkReload(1_010_000, s)).toBe(false);
    expect(claimChunkReload(1_040_000, s)).toBe(true);
  });

  it("이상한 저장값은 없는 것으로 본다", () => {
    const s = memoryStorage();
    s.setItem("chunk-reload-at", "abc");
    expect(claimChunkReload(5, s)).toBe(true);
  });
});
