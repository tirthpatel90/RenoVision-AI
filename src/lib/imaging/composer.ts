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

  // 1. Decode original image to raw RGBA pixels (capped at 1536px for fast rendering)
  let baseImg = sharp(originalBuffer, { failOn: "none" }).ensureAlpha();
  const meta = await baseImg.metadata();
  let width = meta.width ?? 1024;
  let height = meta.height ?? 1024;

  // Reduced from 1920→1536 — 35% fewer pixels, proportionally faster compositing
  if (width > 1536 || height > 1536) {
    const resizedBuf = await baseImg.resize(1536, 1536, { fit: "inside", withoutEnlargement: true }).toBuffer();
    baseImg = sharp(resizedBuf, { failOn: "none" }).ensureAlpha();
    const resizedMeta = await baseImg.metadata();
    width = resizedMeta.width ?? width;
    height = resizedMeta.height ?? height;
  }

  const { data: rawPixels } = await baseImg.raw().toBuffer({ resolveWithObject: true });
  // Typed arrays for faster indexing (no bounds checks in V8)
  const src = new Uint8Array(rawPixels.buffer, rawPixels.byteOffset, rawPixels.length);
  const out = new Uint8Array(src.length);
  out.set(src); // copy original pixels

  // 2. Identify assigned regions and map them
  const assignedRegionIds = new Set(assignments.map((a) => a.regionId));
  const regionMap = new Map<string, RegionSpatial>();
  for (const r of regions) regionMap.set(r.id, r);

  // 3. Pre-compute masks in PARALLEL (sharp SVG rasterization is the main bottleneck)
  type RegionWork = {
    assignment: DesignAssignmentSpatial;
    region: RegionSpatial;
    mask: Buffer;
    bb: ReturnType<typeof polygonBBox>;
  };
  const validWork: { assignment: DesignAssignmentSpatial; region: RegionSpatial; holes: import("../geometry").Polygon[] }[] = [];
  for (const assignment of assignments) {
    const region = regionMap.get(assignment.regionId);
    if (!region || !region.polygon || region.polygon.length < 3) continue;
    const holes = findHolesForRegion(region, regions, assignedRegionIds);
    validWork.push({ assignment, region, holes });
  }

  // Parallel mask rasterization — all sharp calls run concurrently
  const preparedWork: RegionWork[] = await Promise.all(
    validWork.map(async ({ assignment, region, holes }) => {
      const mask = await renderPolygonMask(region.polygon, holes, width, height);
      const bb = polygonBBox(region.polygon);
      return { assignment, region, mask, bb };
    })
  );

  // 4. Composite each region onto the output (pixel loop, now with pre-computed masks)
  for (const { assignment, mask, bb } of preparedWork) {
    const baseColor = resolveMaterialColor(assignment);
    const category = assignment.material.category;
    const finish = (assignment.finishChoice || assignment.material.finish || "Matte").toLowerCase();
    const isGloss = finish === "gloss";
    const isSatin = finish === "satin";

    // Pixel bounding box (avoid looping over unmasked areas)
    const minPxX = Math.max(0, Math.floor(bb.minX * width) - 2);
    const maxPxX = Math.min(width - 1, Math.ceil(bb.maxX * width) + 2);
    const minPxY = Math.max(0, Math.floor(bb.minY * height) - 2);
    const maxPxY = Math.min(height - 1, Math.ceil(bb.maxY * height) + 2);

    // Pre-extract base color values for hot loop
    const bR = baseColor.r;
    const bG = baseColor.g;
    const bB = baseColor.b;

    for (let y = minPxY; y <= maxPxY; y++) {
      const rowOffset = y * width;
      for (let x = minPxX; x <= maxPxX; x++) {
        const i = rowOffset + x;
        const maskVal = mask[i];
        if (maskVal === 0) continue;

        const pixelIdx = i << 2; // i * 4 via bit shift
        const origR = src[pixelIdx];
        const origG = src[pixelIdx + 1];
        const origB = src[pixelIdx + 2];

        // Perceptual luminance (0..1), clamped to preserve daylight/shadows
        const lum = (0.299 * origR + 0.587 * origG + 0.114 * origB) * 0.003921568627; // /255
        const clampedLum = lum < 0.08 ? 0.08 : lum > 0.92 ? 0.92 : lum;

        // Procedural texture modulation
        const tex = getTextureModulation(category, x, y);

        // Lighting: At neutral daylight (0.5), lightFactor ≈ 0.9
        const lightFactor = 0.32 + 1.16 * clampedLum;

        let targetR = (bR + tex.rMod) * lightFactor;
        let targetG = (bG + tex.gMod) * lightFactor;
        let targetB = (bB + tex.bMod) * lightFactor;

        // Finish sheen (specular highlight)
        if (isGloss && clampedLum > 0.65) {
          const spec = (clampedLum - 0.65) * 70;
          targetR += spec;
          targetG += spec;
          targetB += spec;
        } else if (isSatin && clampedLum > 0.60) {
          const spec = (clampedLum - 0.60) * 35;
          targetR += spec;
          targetG += spec;
          targetB += spec;
        }

        // Effective alpha (mask edge anti-aliasing + material transparency)
        const alpha = (maskVal * 0.003921568627) * tex.alphaScale; // maskVal/255
        const invAlpha = 1.0 - alpha;

        // Alpha composite
        out[pixelIdx]     = clamp(invAlpha * origR + alpha * targetR);
        out[pixelIdx + 1] = clamp(invAlpha * origG + alpha * targetG);
        out[pixelIdx + 2] = clamp(invAlpha * origB + alpha * targetB);
        out[pixelIdx + 3] = 255;
      }
    }
  }

  // 5. Encode to PNG — compressionLevel 2 is ~2-3× faster than 4 with <5% size increase
  const imageBuffer = await sharp(Buffer.from(out.buffer, out.byteOffset, out.byteLength), {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 2 })
    .toBuffer();

  const performanceMs = Date.now() - startTime;
  return { imageBuffer, performanceMs };
}
