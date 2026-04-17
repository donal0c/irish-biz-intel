import naceCodes from "../data/nace-codes.json";
import type { NACEMap } from "./types.js";

let naceMapCache: NACEMap | null = null;

export function loadNACECodes(): NACEMap {
  if (!naceMapCache) {
    const filteredEntries = Object.entries(naceCodes).filter(
      ([key, value]) => !key.startsWith("_") && typeof value === "string",
    );

    naceMapCache = Object.fromEntries(filteredEntries) as NACEMap;
  }

  return naceMapCache ?? {};
}

export function getNACEDescription(code: number | string | null | undefined): string | undefined {
  if (code === null || code === undefined) {
    return undefined;
  }

  const normalized = typeof code === "number" ? String(code) : code.trim();
  return loadNACECodes()[normalized];
}
