// AIService provider abstraction.
// Standardized on the Google Gemini API for multimodal reasoning and vision.
// Authoritative geometry, estimation, and core visualization are handled deterministically.
//
// NEVER import this from client code.

import { GoogleGenAI } from "@google/genai";
import { createLogger } from "../logger";

const log = createLogger("ai-provider");

let geminiInstance: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    log.debug("GEMINI_API_KEY is not set; AI operations will use deterministic fallbacks.");
    return null;
  }
  if (!geminiInstance) {
    geminiInstance = new GoogleGenAI({ apiKey });
  }
  return geminiInstance;
}

export function geminiVisionModel(): string {
  return process.env.GEMINI_VISION_MODEL || "gemini-3.5-flash-lite";
}

export function geminiModelCandidates(): string[] {
  const configured = geminiVisionModel();
  const pool = [configured, "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash"];
  return Array.from(new Set(pool));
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
