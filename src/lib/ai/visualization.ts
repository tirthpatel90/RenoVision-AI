// VisualizationService — generates structure-preserved redesigned images of the
// user's ACTUAL house. Uses the authoritative deterministic spatial composition
// engine (polygon masks + luminance lighting transfer + texture modulation + opening protection).
// Requires ZERO generative AI calls; 100% offline, deterministic, and accurate.

import { createLogger } from "../logger";
import { visualizationPrompt, type VisualizationPromptInput } from "./prompts";
import type { RegionSpatial } from "../imaging/masking";
import type { DesignAssignmentSpatial, MaterialInfo } from "../imaging/composer";
import { composeDeterministicVisualization } from "../imaging/composer";
import type { Polygon } from "../geometry";

const log = createLogger("visualization");

export class VisualizationError extends Error {
  userMessage: string;
  constructor(userMessage: string, detail?: string) {
    super(detail || userMessage);
    this.userMessage = userMessage;
  }
}

export interface VisualizationAssignmentInput {
  regionId?: string;
  regionLabel: string;
  regionType: string;
  material?: MaterialInfo;
  materialName?: string;
  materialCategory?: string;
  colorName?: string | null;
  colorChoice?: string | null;
  finish?: string | null;
  finishChoice?: string | null;
  polygon?: Polygon;
}

export interface VisualizationInput {
  designName: string;
  regions?: RegionSpatial[];
  assignments: VisualizationAssignmentInput[];
}

export interface VisualizationResult {
  imageBuffer: Buffer;
  promptUsed: string;
  performanceMs: number;
}

export async function generateVisualization(opts: {
  originalBuffer: Buffer;
  mimeType: string;
  input: VisualizationInput;
  width: number;
  height: number;
  onProgress?: (label: string) => void;
}): Promise<VisualizationResult> {
  const { originalBuffer, input, onProgress } = opts;

  onProgress?.("Preparing surface map");

  // Build human-readable prompt summary
  const promptInput: VisualizationPromptInput = {
    designName: input.designName,
    assignments: input.assignments.map((a) => ({
      regionLabel: a.regionLabel,
      regionType: a.regionType,
      materialName: a.material?.name ?? a.materialName ?? "Custom Material",
      materialCategory: a.material?.category ?? a.materialCategory ?? "PAINT",
      colorName: a.colorName,
      colorChoice: a.colorChoice,
      finish: a.finishChoice ?? a.finish,
    })),
  };
  const promptUsed = visualizationPrompt(promptInput);

  // Normalize spatial regions
  let spatialRegions: RegionSpatial[] = input.regions ? [...input.regions] : [];
  if (spatialRegions.length === 0) {
    for (const a of input.assignments) {
      if (a.polygon) {
        spatialRegions.push({
          id: a.regionId || a.regionLabel,
          type: a.regionType,
          label: a.regionLabel,
          polygon: a.polygon,
        });
      }
    }
  }

  // Normalize spatial assignments
  const spatialAssignments: DesignAssignmentSpatial[] = input.assignments.map((a, idx) => {
    const regId = a.regionId || a.regionLabel || `reg-${idx}`;
    const mat: MaterialInfo = a.material || {
      name: a.materialName || "Material",
      category: a.materialCategory || "PAINT",
      finish: a.finishChoice || a.finish || "Matte",
    };
    return {
      regionId: regId,
      material: mat,
      colorChoice: a.colorChoice,
      colorName: a.colorName,
      finishChoice: a.finishChoice || a.finish,
    };
  });

  try {
    onProgress?.("Applying materials");

    // Core deterministic renderer: polygon masks + luminance lighting preservation
    const { imageBuffer, performanceMs } = await composeDeterministicVisualization({
      originalBuffer,
      regions: spatialRegions,
      assignments: spatialAssignments,
    });

    onProgress?.("Finalizing image");

    log.info("deterministic visualization generated successfully", {
      regionsCount: spatialRegions.length,
      assignmentsCount: spatialAssignments.length,
      performanceMs,
    });

    return { imageBuffer, promptUsed, performanceMs };
  } catch (err) {
    if (err instanceof VisualizationError) throw err;
    log.error("deterministic visualization failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    throw new VisualizationError(
      "We couldn't generate the visualization right now. Your material choices are saved — please retry in a moment.",
      err instanceof Error ? err.message : String(err)
    );
  }
}
