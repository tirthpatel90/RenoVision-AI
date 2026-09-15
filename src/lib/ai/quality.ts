// ImageQualityService — combines DETERMINISTIC image statistics (sharp) with
// VLM semantic checks. Deterministic checks always run; the VLM adds building
// presence / exterior orientation / obstruction / perspective judgement.
// If the VLM fails, deterministic results still gate usability (graceful degradation).

import sharp from "sharp";
import { getGeminiClient, extractJson, geminiModelCandidates } from "./provider";
import { QUALITY_ANALYSIS_PROMPT } from "./prompts";
import { createLogger } from "../logger";

const log = createLogger("quality");

export interface QualityCheck {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  score?: number; // 0..1
}

export interface QualityReport {
  usable: boolean;
  verdict: string;
  checks: QualityCheck[];
  detector: string;
  stats: {
    width: number;
    height: number;
    brightness: number; // 0..255 mean luminance
    contrast: number; // stddev of luminance
    sharpness: number; // edge energy score
  };
}

const MIN_DIMENSION = 512;
const MAX_DIMENSION = 8192;
const MIN_AREA_RATIO = 0.15; // building must occupy at least 15% of frame

interface DeterministicStats {
  width: number;
  height: number;
  brightness: number;
  contrast: number;
  sharpness: number;
}

async function deterministicStats(buffer: Buffer): Promise<DeterministicStats> {
  const img = sharp(buffer, { failOn: "none" });
  const meta = await img.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  // luminance stats (greyscale)
  const stats = await sharp(buffer).greyscale().stats();
  const ch = stats.channels[0];
  const mean = ch?.mean ?? 128;
  const stddev = ch?.stdev ?? 40;

  // edge energy / sharpness proxy: downsample, highpass (Laplacian-like) via differences
  // Resize to a fixed budget for fast & consistent compute across image sizes
  const small = await sharp(buffer).greyscale().resize(320, 320, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const data = small.data;
  const w = small.info.width;
  const h = small.info.height;
  let edgeEnergy = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const idx = y * w + x;
      // 4-neighbor difference
      const d = Math.abs(data[idx] * 4 - data[idx - 1] - data[idx + 1] - data[idx - w] - data[idx + w]);
      edgeEnergy += d;
      count++;
    }
  }
  const sharpness = Math.sqrt(edgeEnergy / Math.max(count, 1)); // ~0 (blurry) to ~100+ (crisp)

  return { width, height, brightness: mean, contrast: stddev, sharpness };
}

interface VlmQuality {
  isBuilding?: boolean;
  isExterior?: boolean;
  buildingCoverage?: number;
  obstruction?: string;
  perspective?: string;
  lighting?: string;
  notes?: string;
}

async function vlmCheck(dataUrl: string): Promise<VlmQuality | null> {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const data = match[2];

  const ai = getGeminiClient();
  if (!ai) return null;

  const models = geminiModelCandidates();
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
          QUALITY_ANALYSIS_PROMPT,
        ],
        config: {
          abortSignal: AbortSignal.timeout(25_000),
          httpOptions: { timeout: 25_000 },
        },
      });

      const text = response.text || "";
      const parsed = extractJson<VlmQuality>(text);
      if (parsed) return parsed;
    } catch (err) {
      const errStr = err instanceof Error ? err.message : String(err);
      log.info(`Gemini quality check model ${currentModel} encountered issue; trying next candidate`, { model: currentModel, err: errStr });
      if (i < models.length - 1) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      log.warn("All Gemini quality check models failed; falling back to deterministic-only", {
        err: errStr,
      });
      return null;
    }
  }
  return null;
}

export async function analyzeImageQuality(buffer: Buffer, mimeType: string): Promise<QualityReport> {
  const stats = await deterministicStats(buffer);
  const checks: QualityCheck[] = [];

  // 1. resolution — use long side for threshold so landscape/portrait both work correctly
  const longSide = Math.max(stats.width, stats.height);
  const shortSide = Math.min(stats.width, stats.height);
  if (longSide >= 1200 && shortSide >= 600) {
    checks.push({ id: "resolution", label: "Resolution", status: "pass", detail: `${stats.width} × ${stats.height} — great for analysis and visualization.` });
  } else if (longSide >= MIN_DIMENSION && shortSide >= MIN_DIMENSION * 0.75) {
    checks.push({ id: "resolution", label: "Resolution", status: "warn", detail: `${stats.width} × ${stats.height} is usable, but a higher-resolution photo improves accuracy.` });
  } else {
    checks.push({ id: "resolution", label: "Resolution", status: "fail", detail: `${stats.width} × ${stats.height} is too small. Please upload a photo at least 800px wide.` });
  }

  // 2. brightness
  if (stats.brightness < 40) {
    checks.push({ id: "brightness", label: "Brightness", status: "fail", detail: "The photo is very dark — surfaces can't be measured reliably. Retake in daylight." });
  } else if (stats.brightness > 225) {
    checks.push({ id: "brightness", label: "Brightness", status: "fail", detail: "The photo is overexposed. Retake with the sun behind you." });
  } else if (stats.brightness < 70 || stats.brightness > 195) {
    checks.push({ id: "brightness", label: "Brightness", status: "warn", detail: "Lighting is a bit uneven. Estimates will still work, but a well-lit photo is better." });
  } else {
    checks.push({ id: "brightness", label: "Brightness", status: "pass", detail: "Lighting looks good." });
  }

  // 3. contrast
  if (stats.contrast < 18) {
    checks.push({ id: "contrast", label: "Contrast", status: "warn", detail: "Low contrast — the facade may look flat and washed out. Region detection may be less accurate." });
  } else {
    checks.push({ id: "contrast", label: "Contrast", status: "pass", detail: "Good tonal range for detecting surfaces." });
  }

  // 4. blur
  if (stats.sharpness < 3) {
    checks.push({ id: "sharpness", label: "Focus", status: "fail", detail: "The photo is too blurry to measure. Hold the camera steady and retake." });
  } else if (stats.sharpness < 7) {
    checks.push({ id: "sharpness", label: "Focus", status: "warn", detail: "Slightly soft focus — usable, but edges may be imprecise." });
  } else {
    checks.push({ id: "sharpness", label: "Focus", status: "pass", detail: "The photo is sharp." });
  }

  // VLM semantic checks — resize to a sensible size before sending to Gemini
  // to avoid large payload issues and speed up the call.
  let vlmDataUrl: string;
  try {
    const resized = await sharp(buffer)
      .rotate()
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    vlmDataUrl = `data:image/jpeg;base64,${resized.toString("base64")}`;
  } catch {
    vlmDataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  }
  const vlm = await vlmCheck(vlmDataUrl);
  let detector = "deterministic";
  let perspective = "unknown";
  let coverage = -1;

  if (vlm) {
    detector = "hybrid-vlm";
    coverage = typeof vlm.buildingCoverage === "number" ? Math.min(1, Math.max(0, vlm.buildingCoverage)) : -1;
    if (vlm.isBuilding === false) {
      checks.push({ id: "building", label: "Building detected", status: "fail", detail: "We couldn't find a clear residential building in this photo. Upload a photo with your house as the main subject." });
    } else if (vlm.isBuilding === true) {
      checks.push({ id: "building", label: "Building detected", status: "pass", detail: "A residential building is clearly visible." });
    }
    if (vlm.isExterior === false) {
      // Downgrade to WARN: rendered/CGI/daylight images of clearly visible buildings are valid.
      // Only block if building itself was also not detected.
      const exteriorStatus: QualityCheck["status"] = vlm.isBuilding === false ? "fail" : "warn";
      checks.push({
        id: "orientation",
        label: "Exterior view",
        status: exteriorStatus,
        detail: exteriorStatus === "fail"
          ? "This doesn't look like an exterior photo of a building. Please upload a photo taken outside, facing the facade."
          : "This may be a render or visualization — it looks fine for region mapping. If it's an actual photo, ensure it's an exterior front-facing view.",
      });
    } else if (vlm.isExterior === true) {
      checks.push({ id: "orientation", label: "Exterior view", status: "pass", detail: "Exterior facade view confirmed." });
    }
    const obsMap: Record<string, [QualityCheck["status"], string]> = {
      none: ["pass", "The facade is clearly visible."],
      minor: ["pass", "Minor obstructions only — no impact on planning."],
      moderate: ["warn", "Some parts of the facade are blocked (trees/vehicles/wires). Measurements for those parts are estimates."],
      severe: ["fail", "Too much of the facade is blocked. Please upload a clearer photo of the building."],
    };
    const obs = obsMap[vlm.obstruction ?? ""] ?? obsMap.moderate;
    if (vlm.obstruction) checks.push({ id: "obstruction", label: "Obstructions", status: obs[0], detail: obs[1] });

    const perMap: Record<string, [QualityCheck["status"], string]> = {
      normal: ["pass", "Straight-on view — best case for measurements."],
      moderate: ["warn", "Moderate perspective distortion — measurements will be approximate."],
      extreme: ["fail", "Extreme viewing angle makes measurements unreliable. Please take the photo facing the facade directly."],
    };
    if (vlm.perspective) {
      perspective = vlm.perspective;
      const per = perMap[vlm.perspective] ?? perMap.moderate;
      checks.push({ id: "perspective", label: "Perspective", status: per[0], detail: per[1] });
    }
    if (vlm.lighting === "poor") {
      checks.push({ id: "vlmLighting", label: "Lighting quality", status: "warn", detail: "Lighting looks poor for analysis (harsh shadows or backlight)." });
    }
  } else {
    checks.push({
      id: "semantic",
      label: "AI visual check",
      status: "warn",
      detail: "The AI visual check is temporarily unavailable. Technical checks passed — you can continue, or upload another photo if unsure.",
    });
  }

  // coverage gate (only when VLM reported)
  if (coverage >= 0 && coverage < MIN_AREA_RATIO && !checks.some((c) => c.id === "building" && c.status === "fail")) {
    checks.push({
      id: "coverage",
      label: "Building size in frame",
      status: coverage < 0.07 ? "fail" : "warn",
      detail: `The building occupies only ~${Math.round(coverage * 100)}% of the photo. Move closer so the house fills more of the frame.`,
    });
  }

  // Hard blockers: resolution (too small), brightness (too dark/blown), sharpness (too blurry),
  // building not detected, severe obstruction, extreme perspective, coverage too low.
  // "orientation" warn-only never blocks — renders & CGI of houses are valid inputs.
  const SOFT_CHECK_IDS = new Set(["orientation", "semantic", "vlmLighting"]);
  const hasFail = checks.some((c) => c.status === "fail" && !SOFT_CHECK_IDS.has(c.id));
  const finalUsable = !hasFail;

  const verdict = finalUsable
    ? vlm?.notes || "This photo looks good for renovation planning."
    : "This photo isn't suitable yet — fix the issues marked in red and upload again.";

  return {
    usable: finalUsable,
    verdict,
    checks,
    detector,
    stats: {
      width: stats.width,
      height: stats.height,
      brightness: Math.round(stats.brightness),
      contrast: Math.round(stats.contrast),
      sharpness: Math.round(stats.sharpness * 10) / 10,
    },
  };
}
