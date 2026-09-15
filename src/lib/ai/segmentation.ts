// SegmentationService — detects major exterior regions via VLM with bbox output,
// validated and converted to editable polygons. Falls back to a conservative
// heuristic (single editable wall region) when AI detection fails, so the user
// can ALWAYS proceed via manual correction.

import { getGeminiClient, extractJson, geminiModelCandidates } from "./provider";
import { segmentationPrompt } from "./prompts";
import { createLogger } from "../logger";
import type { Polygon } from "../geometry";

const log = createLogger("segmentation");

export interface DetectedRegionDraft {
  type: string;
  label: string;
  polygon: Polygon; // normalized 0..1
  confidence: number;
  areaRatio: number;
  source: "ai" | "manual";
}

interface VlmRegion {
  type?: string;
  label?: string;
  bbox?: number[]; // [x1,y1,x2,y2] in 0..1000
  polygon?: Array<{ x: number; y: number }>;
  confidence?: number;
}

interface VlmSegmentation {
  detected?: boolean;
  confidenceNote?: string;
  regions?: VlmRegion[];
}

const VALID_TYPES = ["WALL", "WINDOW", "DOOR", "BALCONY", "PILLAR", "PARAPET", "GATE", "ROOF_EDGE"];

function bboxToPolygon(bbox: number[]): Polygon {
  const norm = bbox.map((v) => Math.min(1, Math.max(0, v / 1000)));
  const x1 = Math.min(norm[0], norm[2]);
  const x2 = Math.max(norm[0], norm[2]);
  const y1 = Math.min(norm[1], norm[3]);
  const y2 = Math.max(norm[1], norm[3]);
  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
}

function polygonAreaRatio(poly: Polygon): number {
  if (poly.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.min(1, Math.abs(area) / 2);
}

function sanitizeRegions(regions: VlmRegion[], maxRegions = 16): DetectedRegionDraft[] {
  const out: DetectedRegionDraft[] = [];
  for (const r of regions) {
    if (!r || typeof r !== "object") continue;
    const type = String(r.type || "").toUpperCase().trim();
    if (!VALID_TYPES.includes(type)) continue;

    let polygon: Polygon | null = null;
    if (Array.isArray(r.polygon) && r.polygon.length >= 3) {
      polygon = r.polygon.map((pt) => ({
        x: Math.min(1, Math.max(0, pt.x > 1 ? pt.x / 1000 : pt.x)),
        y: Math.min(1, Math.max(0, pt.y > 1 ? pt.y / 1000 : pt.y)),
      }));
    } else if (Array.isArray(r.bbox) && r.bbox.length === 4 && r.bbox.every((v) => typeof v === "number" && !Number.isNaN(v))) {
      polygon = bboxToPolygon(r.bbox);
    }

    if (!polygon || polygon.length < 3) continue;
    const areaRatio = polygonAreaRatio(polygon);
    if (areaRatio < 0.0004) continue;
    const confidence = typeof r.confidence === "number" ? Math.min(1, Math.max(0.05, r.confidence)) : 0.7;
    const label = String(r.label || type.charAt(0) + type.slice(1).toLowerCase()).slice(0, 60);
    out.push({ type, label, polygon, confidence, areaRatio, source: "ai" });
    if (out.length >= maxRegions) break;
  }
  return out;
}

/** Heuristic fallback: one large editable wall region covering the central facade. */
export function heuristicRegions(): DetectedRegionDraft[] {
  return [
    {
      type: "WALL",
      label: "Main Wall (auto — please adjust)",
      polygon: [
        { x: 0.15, y: 0.2 },
        { x: 0.85, y: 0.2 },
        { x: 0.85, y: 0.9 },
        { x: 0.15, y: 0.9 },
      ],
      confidence: 0.4,
      areaRatio: 0.48,
      source: "manual",
    },
  ];
}

export interface SegmentationResult {
  regions: DetectedRegionDraft[];
  detector: "vlm" | "heuristic";
  note: string;
}

export async function detectRegions(dataUrl: string): Promise<SegmentationResult> {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      log.info("Gemini API key not configured; using heuristic fallback for region detection");
      return {
        regions: heuristicRegions(),
        detector: "heuristic",
        note: "AI detection is not configured. A starting wall region was added — please adjust it and mark additional areas in the editor.",
      };
    }

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return {
        regions: heuristicRegions(),
        detector: "heuristic",
        note: "Invalid image format for AI detection. A starting wall region was added.",
      };
    }
    const mimeType = match[1];
    const data = match[2];

    const models = geminiModelCandidates();
    let parsed: VlmSegmentation | null = null;

    for (let i = 0; i < models.length; i++) {
      const currentModel = models[i];
      try {
        const response = await ai.models.generateContent({
          model: currentModel,
          contents: [
            {
              inlineData: {
                mimeType,
                data,
              },
            },
            segmentationPrompt(),
          ],
          config: {
            abortSignal: AbortSignal.timeout(25_000),
            httpOptions: { timeout: 25_000 },
          },
        });

        const text = response.text || "";
        parsed = extractJson<VlmSegmentation>(text);
        if (parsed) break;
      } catch (err) {
        const errStr = err instanceof Error ? err.message : String(err);
        log.info(`Gemini segmentation model ${currentModel} encountered issue; trying next candidate`, { model: currentModel, err: errStr });
        if (i < models.length - 1) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        log.error("All Gemini segmentation models failed; falling back to heuristic", { err: errStr });
        break;
      }
    }

    if (!parsed || parsed.detected === false || !Array.isArray(parsed.regions) || parsed.regions.length === 0) {
      log.warn("Gemini segmentation returned no usable regions; using heuristic fallback");
      return {
        regions: heuristicRegions(),
        detector: "heuristic",
        note: "We couldn't confidently auto-detect the building's regions. A starting wall region was added — please mark the other areas (windows, balcony, pillars…) yourself in the editor.",
      };
    }
    const regions = sanitizeRegions(parsed.regions);
    if (regions.length === 0) {
      return {
        regions: heuristicRegions(),
        detector: "heuristic",
        note: "Auto-detection results were too rough to use. A starting wall region was added — please adjust it and add the other areas yourself.",
      };
    }
    // sort walls first, then by area desc for stable ordering
    regions.sort((a, b) => {
      const rank = (t: string) => (t === "WALL" ? 0 : t === "DOOR" ? 1 : t === "WINDOW" ? 2 : 3);
      const d = rank(a.type) - rank(b.type);
      return d !== 0 ? d : b.areaRatio - a.areaRatio;
    });
    return {
      regions,
      detector: "vlm",
      note: parsed.confidenceNote || "Regions detected automatically. Please review and correct anything that looks off.",
    };
  } catch (err) {
    log.error("Gemini segmentation failed; heuristic fallback", {
      err: err instanceof Error ? err.message : String(err),
    });
    return {
      regions: heuristicRegions(),
      detector: "heuristic",
      note: "Automatic detection is temporarily unavailable. A starting wall region was added — please mark the areas yourself in the editor.",
    };
  }
}

