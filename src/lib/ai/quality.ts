// ImageQualityService — combines DETERMINISTIC image statistics (sharp) with
// VLM semantic checks. Deterministic checks always run; the VLM adds building
// presence / exterior orientation / obstruction / perspective judgement.
// If the VLM fails, deterministic results still gate usability (graceful degradation).

import sharp from "sharp";
import { getZAI, extractJson, visionModel } from "./provider";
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

const MIN_DIMENSION = 480;
const MIN_AREA_RATIO = 0.15; // building must occupy at least 15% of frame

async function deterministicStats(buffer: Buffer) {
  const img = sharp(buffer, { failOn: "none" });
  const meta = await img.metadata();
  const { width, height } = meta;
  if (!width || !height) throw new Error("UNSUPPORTED_IMAGE");

  const { data, info } = await img
    .clone()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // mean & stddev (brightness/contrast)
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  const mean = sum / data.length;
  let varSum = 0;
  for (let i = 0; i < data.length; i++) varSum += (data[i] - mean) ** 2;
  const stddev = Math.sqrt(varSum / data.length);

  // Laplacian-ish edge energy on a downscaled grayscale (fast blur estimate)
  const small = await sharp(buffer).greyscale().resize(320, 320, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const w = small.info.width;
  const h = small.info.height;
  const px = small.data;
  let edgeEnergy = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * px[i] - px[i - 1] - px[i + 1] - px[i - w] - px[i + w];
      edgeEnergy += lap * lap;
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
  try {
    const zai = await getZAI();
    const response = await zai.chat.completions.createVision({
      model: visionModel(),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: QUALITY_ANALYSIS_PROMPT },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
      thinking: { type: "disabled" },
    });
    const text = response.choices[0]?.message?.content ?? "";
    const parsed = extractJson<VlmQuality>(text);
    return parsed;
  } catch (err) {
    log.warn("VLM quality check failed; falling back to deterministic-only", {
      err: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function analyzeImageQuality(buffer: Buffer, mimeType: string): Promise<QualityReport> {
  const stats = await deterministicStats(buffer);
  const checks: QualityCheck[] = [];

  // 1. resolution
  if (stats.width >= 1024 && stats.height >= 768) {
    checks.push({ id: "resolution", label: "Resolution", status: "pass", detail: `${stats.width} × ${stats.height} — great for analysis and visualization.` });
  } else if (stats.width >= MIN_DIMENSION && stats.height >= MIN_DIMENSION) {
    checks.push({ id: "resolution", label: "Resolution", status: "warn", detail: `${stats.width} × ${stats.height} is usable, but a higher-resolution photo improves accuracy.` });
  } else {
    checks.push({ id: "resolution", label: "Resolution", status: "fail", detail: `${stats.width} × ${stats.height} is too small. Please upload a photo that is at least ${MIN_DIMENSION}px on both sides.` });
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

  // VLM semantic checks
  const base64 = buffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64}`;
  const vlm = await vlmCheck(dataUrl);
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
      checks.push({ id: "orientation", label: "Exterior view", status: "fail", detail: "This doesn't look like an exterior photo of a building. Please upload a photo taken outside, facing the facade." });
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

  const hasFail = checks.some((c) => c.status === "fail");
  const failCount = checks.filter((c) => c.status === "fail").length;
  const usable = !hasFail || (failCount === 1 && perspective === "extreme" === false && false); // any fail → not usable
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
