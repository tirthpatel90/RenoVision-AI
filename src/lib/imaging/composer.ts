// Deterministic Surface Composer — applies material colors, procedural architectural
// textures, and surface finishes directly to the original photo through authoritative
// polygon masks with natural lighting/luminance preservation.
// Requires ZERO generative AI calls; 100% deterministic, offline-capable, and fast.

import sharp from "sharp";
import type { RegionSpatial } from "./masking";
import { renderPolygonMask, findHolesForRegion } from "./masking";
import { polygonBBox } from "../geometry";

export interface MaterialInfo {
  name: string;
  category: string;
  finish?: string | null;
  swatchColors?: string | null;
  colorOptions?: string | null;
}

export interface DesignAssignmentSpatial {
  regionId: string;
  material: MaterialInfo;
  colorChoice?: string | null;
  colorName?: string | null;
  finishChoice?: string | null;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string): RGB {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  return { r: 217, g: 119, b: 6 }; // default terracotta
}

const DEFAULT_CATEGORY_COLORS: Record<string, RGB> = {
  PAINT: { r: 220, g: 215, b: 205 }, // warm stone white
  STONE_CLADDING: { r: 180, g: 165, b: 150 }, // beige sandstone
  TILES: { r: 160, g: 155, b: 150 }, // grey ceramic tile
  TEXTURE: { r: 205, g: 190, b: 175 }, // textured plaster
  GLASS_RAILING: { r: 180, g: 210, b: 225 }, // light tinted glass
  METAL_RAILING: { r: 45, g: 45, b: 48 }, // dark architectural steel
  PANELS: { r: 195, g: 190, b: 185 }, // modern composite panel
};

function resolveMaterialColor(assignment: DesignAssignmentSpatial): RGB {
  if (assignment.colorChoice && /^#[0-9a-fA-F]{3,6}$/.test(assignment.colorChoice)) {
    return parseHexColor(assignment.colorChoice);
  }
  if (assignment.material.swatchColors) {
    try {
      const parsed = JSON.parse(assignment.material.swatchColors);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "string") {
        return parseHexColor(parsed[0]);
      }
    } catch {
      /* ignore */
    }
  }
  const cat = assignment.material.category.toUpperCase();
  return DEFAULT_CATEGORY_COLORS[cat] || { r: 210, g: 200, b: 190 };
}

function clamp(val: number, min = 0, max = 255): number {
  return Math.min(max, Math.max(min, Math.round(val)));
}

/**
 * Calculates a procedural micro-texture modulation factor for a given pixel coordinate
 * based on the material category.
 */
function getTextureModulation(
  category: string,
  x: number,
  y: number
): { rMod: number; gMod: number; bMod: number; alphaScale: number } {
  const cat = category.toUpperCase();

  switch (cat) {
    case "STONE_CLADDING": {
      // Stacked stone: horizontal mortar joints every 22px, staggered vertical joints
      const blockH = 22;
      const blockW = 60;
      const row = Math.floor(y / blockH);
      const isHorizontalJoint = y % blockH < 2;
      const offsetX = (row % 2) * (blockW / 2);
      const isVerticalJoint = (x + offsetX) % blockW < 2;

      // Subtle pseudo-random tone variation per stone block
      const blockSeed = Math.sin(row * 12.9898 + Math.floor((x + offsetX) / blockW) * 78.233) * 43758.5453;
      const toneVariation = ((blockSeed - Math.floor(blockSeed)) - 0.5) * 28;

      if (isHorizontalJoint || isVerticalJoint) {
        return { rMod: -45, gMod: -45, bMod: -45, alphaScale: 1.0 };
      }
      return { rMod: toneVariation, gMod: toneVariation, bMod: toneVariation, alphaScale: 1.0 };
    }

    case "TILES": {
      // Modern facade tiles: 36x36 grid with clean grout lines
      const tileSize = 36;
      const isGrout = x % tileSize < 2 || y % tileSize < 2;
      if (isGrout) {
        return { rMod: -35, gMod: -35, bMod: -35, alphaScale: 1.0 };
      }
      // Subtle bevel highlight on top/left edges
      const isBevel = x % tileSize === 2 || y % tileSize === 2;
      const bevelMod = isBevel ? 15 : 0;
      return { rMod: bevelMod, gMod: bevelMod, bMod: bevelMod, alphaScale: 1.0 };
    }

    case "PANELS": {
      // Architectural cladding panels: wide 54px horizontal shadow gaps
      const panelH = 54;
      const isGap = y % panelH < 3;
      if (isGap) {
        return { rMod: -50, gMod: -50, bMod: -50, alphaScale: 1.0 };
      }
      return { rMod: 0, gMod: 0, bMod: 0, alphaScale: 1.0 };
    }

    case "TEXTURE": {
      // Organic stipple plaster grit
      const noise = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 16 - 8;
      return { rMod: noise, gMod: noise, bMod: noise, alphaScale: 1.0 };
    }

    case "GLASS_RAILING": {
      // Glass railing: semi-transparent tint with crisp polished top edge handrail
      const isTopRail = y % 30 < 3;
      if (isTopRail) {
        return { rMod: 40, gMod: 45, bMod: 50, alphaScale: 0.95 };
      }
      return { rMod: 0, gMod: 5, bMod: 15, alphaScale: 0.65 };
    }

    case "METAL_RAILING": {
      // Vertical metal balusters spaced 16px
      const isBaluster = x % 16 < 3;
      const isTopRail = y % 40 < 4;
      if (isBaluster || isTopRail) {
        return { rMod: 0, gMod: 0, bMod: 0, alphaScale: 0.95 };
      }
      // Void between balusters shows original background with slight shadow
      return { rMod: -20, gMod: -20, bMod: -20, alphaScale: 0.25 };
    }

    default: // PAINT or other
      return { rMod: 0, gMod: 0, bMod: 0, alphaScale: 1.0 };
  }
}

/**
 * Renders a full deterministic visualization of the user's house.
 * Uses authoritative polygon masks, luminance lighting transfer, texture modulation,
 * and protected opening exclusion.
 */
export async function composeDeterministicVisualization(params: {
  originalBuffer: Buffer;
  regions: RegionSpatial[];
  assignments: DesignAssignmentSpatial[];
}): Promise<{ imageBuffer: Buffer; performanceMs: number }> {
  const startTime = Date.now();

  const { originalBuffer, regions, assignments } = params;

  // 1. Decode original image to raw RGBA pixels (capped at 1920px for fast rendering)
  let baseImg = sharp(originalBuffer, { failOn: "none" }).ensureAlpha();
  const meta = await baseImg.metadata();
  let width = meta.width ?? 1024;
  let height = meta.height ?? 1024;

  if (width > 1920 || height > 1920) {
    const resizedBuf = await baseImg.resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).toBuffer();
    baseImg = sharp(resizedBuf, { failOn: "none" }).ensureAlpha();
    const resizedMeta = await baseImg.metadata();
    width = resizedMeta.width ?? width;
    height = resizedMeta.height ?? height;
  }

  const { data: rawPixels } = await baseImg.raw().toBuffer({ resolveWithObject: true });
  // Working output buffer cloned from original
  const outPixels = Buffer.from(rawPixels);

  // 2. Identify assigned regions and map them
  const assignedRegionIds = new Set(assignments.map((a) => a.regionId));
  const regionMap = new Map<string, RegionSpatial>();
  for (const r of regions) regionMap.set(r.id, r);

  // 3. Process each assigned region in sequence
  for (const assignment of assignments) {
    const region = regionMap.get(assignment.regionId);
    if (!region || !region.polygon || region.polygon.length < 3) continue;

    // Find all protected openings and child features that must be subtracted at the mask level
    const holes = findHolesForRegion(region, regions, assignedRegionIds);

    // Rasterize the authoritative anti-aliased mask with holes subtracted
    const maskBuffer = await renderPolygonMask(region.polygon, holes, width, height);

    const baseColor = resolveMaterialColor(assignment);
    const category = assignment.material.category;
    const finish = (assignment.finishChoice || assignment.material.finish || "Matte").toLowerCase();

    // Compute bounding box in pixel coordinates to avoid looping over unmasked areas
    const bb = polygonBBox(region.polygon);
    const minPxX = Math.max(0, Math.floor(bb.minX * width) - 2);
    const maxPxX = Math.min(width - 1, Math.ceil(bb.maxX * width) + 2);
    const minPxY = Math.max(0, Math.floor(bb.minY * height) - 2);
    const maxPxY = Math.min(height - 1, Math.ceil(bb.maxY * height) + 2);

    // Iterate through bounding box pixels and composite within the mask
    for (let y = minPxY; y <= maxPxY; y++) {
      const rowOffset = y * width;
      for (let x = minPxX; x <= maxPxX; x++) {
        const i = rowOffset + x;
        const maskVal = maskBuffer[i];
        if (maskVal === 0) continue; // Outside mask or inside protected opening — 100% skip

        const pixelIdx = i * 4;
        const origR = rawPixels[pixelIdx];
        const origG = rawPixels[pixelIdx + 1];
        const origB = rawPixels[pixelIdx + 2];

        // Calculate perceptual luminance of original pixel (0..1)
        const lum = (0.299 * origR + 0.587 * origG + 0.114 * origB) / 255.0;
        // Clamp luminance to preserve daylight and deep architectural shadows
        const clampedLum = Math.min(0.92, Math.max(0.08, lum));

        // Calculate procedural texture modulation
        const tex = getTextureModulation(category, x, y);

        // Natural pigment reflectance modulated by original daylight/shadow
        // At neutral daylight (0.5), lightFactor ≈ 0.9. High sun ≈ 1.25. Shadow ≈ 0.5.
        const lightFactor = 0.32 + 1.16 * clampedLum;

        let targetR = (baseColor.r + tex.rMod) * lightFactor;
        let targetG = (baseColor.g + tex.gMod) * lightFactor;
        let targetB = (baseColor.b + tex.bMod) * lightFactor;

        // Apply finish sheen (specular highlight curve)
        if (finish === "gloss") {
          if (clampedLum > 0.65) {
            const spec = (clampedLum - 0.65) * 70;
            targetR += spec;
            targetG += spec;
            targetB += spec;
          }
        } else if (finish === "satin") {
          if (clampedLum > 0.60) {
            const spec = (clampedLum - 0.60) * 35;
            targetR += spec;
            targetG += spec;
            targetB += spec;
          }
        }

        // Effective alpha considering mask edge anti-aliasing and material transparency
        const alpha = (maskVal / 255.0) * tex.alphaScale;

        // Alpha composite over original pixel
        outPixels[pixelIdx] = clamp((1 - alpha) * origR + alpha * targetR);
        outPixels[pixelIdx + 1] = clamp((1 - alpha) * origG + alpha * targetG);
        outPixels[pixelIdx + 2] = clamp((1 - alpha) * origB + alpha * targetB);
        // Alpha channel remains fully opaque (255)
        outPixels[pixelIdx + 3] = 255;
      }
    }
  }

  // 4. Encode back to PNG with balanced compression (much faster CPU encoding)
  const imageBuffer = await sharp(outPixels, {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 4 })
    .toBuffer();

  const performanceMs = Date.now() - startTime;
  return { imageBuffer, performanceMs };
}
