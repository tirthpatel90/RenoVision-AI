// AIService provider abstraction. All AI capabilities are accessed through this
// layer; providers can be substituted via env config without touching business logic.
//
//   AI_PROVIDER=zai (default) — z-ai-web-dev-sdk (VLM + image edit)
//   Future providers implement the same interfaces below.
//
// NEVER import this from client code.

import ZAI from "z-ai-web-dev-sdk";
import { createLogger } from "../logger";

const log = createLogger("ai-provider");

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

export async function getZAI() {
  if (!zaiInstance) {
    zaiInstance = await ZAI.create();
  }
  return zaiInstance;
}

/** Robust JSON extraction from an LLM response (handles markdown fences, prose). */
export function extractJson<T>(text: string): T | null {
  if (!text) return null;
  // strip markdown code fences
  let cleaned = text.replace(/```json/gi, "```").trim();
  const fenceMatch = cleaned.match(/```([\s\S]*?)```/);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  // try direct parse
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    /* continue */
  }
  // find outermost JSON object or array
  for (const [open, close] of [
    ["{", "}"],
    ["[", "]"],
  ] as const) {
    const start = cleaned.indexOf(open);
    const end = cleaned.lastIndexOf(close);
    if (start !== -1 && end > start) {
      const candidate = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch {
        /* continue */
      }
    }
  }
  return null;
}

export function visionModel(): string {
  return process.env.VISION_MODEL || "glm-4.5v";
}

export function visualizationModel(): string {
  return process.env.VISUALIZATION_MODEL || "cogview-4";
}

log.debug("AI provider initialized", { provider: process.env.AI_PROVIDER || "zai" });
