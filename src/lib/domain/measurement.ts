// MeasurementService — estimates real-world surface areas from region polygons
// using a reference-scale model. All results are clearly ESTIMATES with
// confidence levels; users can supply a known reference (e.g. main door size)
// to improve accuracy.
//
// Method:
//  1. Regions are stored in normalized [0..1] image space.
//  2. A scale (ft-per-pixel on each axis) is derived from a reference: either
//     user-supplied dimensions for a chosen region, or an auto-detected door
//     (assumed 3.5ft × 7ft), or a documented facade-width fallback.
//  3. Area(sq.ft) = polygonArea(normalized) × W_px × scale_x × H_px × scale_y
//  4. Openings (windows/doors/gates) are deducted from wall areas via polygon
//     overlap sampling.
//
// Honest limitations: single-scale assumption ignores perspective; unusual
// architecture degrades accuracy. Confidence flags communicate this.

import { type Polygon, polygonArea, polygonBBox, overlapRatio } from "../geometry";

export type Confidence = "HIGH" | "MODERATE" | "LOW";

export interface RegionForMeasurement {
  id: string;
  type: string;
  label: string;
  polygon: Polygon;
  areaRatio: number;
  accepted: boolean;
}

export interface ReferenceInput {
  referenceType: string; // DOOR | WINDOW | WALL_WIDTH | OTHER
  refRegionId?: string | null;
  refWidthFt?: number | null;
  refHeightFt?: number | null;
}

export interface RegionMeasurement {
  regionId: string;
  label: string;
  type: string;
  areaSqft: number;
  lengthFt?: number; // for linear features (railings)
  confidence: Confidence;
  note?: string;
}

export interface MeasurementResult {
  scale: { ftPerPxX: number; ftPerPxY: number } | null;
  referenceUsed: { type: string; label: string; widthFt?: number; heightFt?: number; auto: boolean } | null;
  confidence: Confidence;
  assumptions: string[];
  regions: RegionMeasurement[];
  wall: { gross: number; openings: number; net: number; confidence: Confidence };
  totals: { wallNet: number; balcony: number; pillar: number; parapet: number; gate: number; roofEdge: number; windowArea: number; doorArea: number };
}

const DEFAULT_DOOR_W = 3.5;
const DEFAULT_DOOR_H = 7;
const DEFAULT_FACADE_WIDTH_FT = 30;

const OPENING_TYPES = new Set(["WINDOW", "DOOR", "GATE"]);

export function computeMeasurements(opts: {
  regions: RegionForMeasurement[];
  imageWidth: number;
  imageHeight: number;
  reference?: ReferenceInput | null;
}): MeasurementResult {
  const { regions, imageWidth, imageHeight } = opts;
  const ref = opts.reference ?? null;
  const assumptions: string[] = [];
  let confidence: Confidence = "LOW";

  const active = regions.filter((r) => r.accepted);

  // ---------- 1. determine scale ----------
  let scale: { ftPerPxX: number; ftPerPxY: number } | null = null;
  let referenceUsed: MeasurementResult["referenceUsed"] = null;
  let refWidthFt: number | null = null;
  let refHeightFt: number | null = null;

  const userRefRegion = ref?.refRegionId ? active.find((r) => r.id === ref.refRegionId) : null;

  if (userRefRegion && ref?.refWidthFt && ref.refWidthFt > 0) {
    // user-provided reference for a specific region
    const bb = polygonBBox(userRefRegion.polygon);
    const wPx = Math.max(bb.width * imageWidth, 1);
    const hPx = Math.max(bb.height * imageHeight, 1);
    refWidthFt = ref.refWidthFt;
    refHeightFt = ref.refHeightFt && ref.refHeightFt > 0 ? ref.refHeightFt : null;
    scale = {
      ftPerPxX: refWidthFt / wPx,
      ftPerPxY: refHeightFt ? refHeightFt / hPx : refWidthFt / wPx, // square-pixel fallback
    };
    referenceUsed = {
      type: ref.referenceType,
      label: userRefRegion.label,
      widthFt: refWidthFt,
      heightFt: refHeightFt ?? undefined,
      auto: false,
    };
    confidence = refHeightFt ? "HIGH" : "MODERATE";
    assumptions.push(
      `Scale derived from your reference: "${userRefRegion.label}" measured at ${refWidthFt} ft wide${refHeightFt ? ` × ${refHeightFt} ft high` : ""}. A single scale is applied across the whole photo.`
    );
  } else {
    // auto: find a door region and assume standard size
    const door = active.find((r) => r.type === "DOOR");
    if (door) {
      const bb = polygonBBox(door.polygon);
      const wPx = Math.max(bb.width * imageWidth, 1);
      const hPx = Math.max(bb.height * imageHeight, 1);
      scale = { ftPerPxX: DEFAULT_DOOR_W / wPx, ftPerPxY: DEFAULT_DOOR_H / hPx };
      referenceUsed = { type: "DOOR", label: door.label, widthFt: DEFAULT_DOOR_W, heightFt: DEFAULT_DOOR_H, auto: true };
      confidence = "MODERATE";
      assumptions.push(
        `Scale auto-estimated from the detected main door, assumed to be a standard ${DEFAULT_DOOR_W} ft × ${DEFAULT_DOOR_H} ft. Enter your actual door size under "Reference measurement" for better accuracy.`
      );
    } else {
      // fallback: assume facade width
      scale = { ftPerPxX: DEFAULT_FACADE_WIDTH_FT / imageWidth, ftPerPxY: DEFAULT_FACADE_WIDTH_FT / imageWidth };
      referenceUsed = { type: "FACADE_WIDTH", label: "Whole facade", widthFt: DEFAULT_FACADE_WIDTH_FT, auto: true };
      confidence = "LOW";
      assumptions.push(
        `No door detected and no reference supplied — we assumed the visible facade is about ${DEFAULT_FACADE_WIDTH_FT} ft wide. Enter a reference measurement (e.g. your main door size) to significantly improve accuracy.`
      );
    }
  }

  // ---------- 2. per-region measurements ----------
  const regionMeasurements: RegionMeasurement[] = active.map((r) => {
    const areaNorm = polygonArea(r.polygon);
    const areaSqft = areaNorm * imageWidth * scale!.ftPerPxX * imageHeight * scale!.ftPerPxY;
    const bb = polygonBBox(r.polygon);
    const lengthFt = bb.width * imageWidth * scale!.ftPerPxX;
    const regConf: Confidence =
      confidence === "HIGH" ? "HIGH" : r.type === "WALL" ? confidence : "LOW";
    return {
      regionId: r.id,
      label: r.label,
      type: r.type,
      areaSqft: Math.round(areaSqft * 10) / 10,
      lengthFt: Math.round(lengthFt * 10) / 10,
      confidence: regConf,
    };
  });

  // ---------- 3. wall net area (gross − openings) ----------
  const walls = active.filter((r) => r.type === "WALL");
  const openings = active.filter((r) => OPENING_TYPES.has(r.type));

  let gross = 0;
  for (const w of walls) {
    const m = regionMeasurements.find((rm) => rm.regionId === w.id);
    if (m) gross += m.areaSqft;
  }

  let openingsArea = 0;
  for (const op of openings) {
    const m = regionMeasurements.find((rm) => rm.regionId === op.id);
    if (!m) continue;
    // deduct only the part of the opening that overlaps a wall
    let maxOverlap = 0;
    for (const w of walls) {
      maxOverlap = Math.max(maxOverlap, overlapRatio(op.polygon, w.polygon));
    }
    openingsArea += m.areaSqft * maxOverlap;
  }
  const wallNet = Math.max(0, gross - openingsArea);

  const sumBy = (type: string) =>
    regionMeasurements.filter((r) => r.type === type).reduce((a, b) => a + b.areaSqft, 0);

  if (openingsArea > 0) {
    assumptions.push(
      `Window, door and gate areas that overlap walls (${Math.round(openingsArea)} sq.ft) were deducted from the paintable wall area.`
    );
  }
  assumptions.push("Visual measurements are approximate: camera perspective, occlusion and unusual architecture can shift results. They are NOT architectural drawings.");

  return {
    scale,
    referenceUsed,
    confidence,
    assumptions,
    regions: regionMeasurements,
    wall: {
      gross: Math.round(gross * 10) / 10,
      openings: Math.round(openingsArea * 10) / 10,
      net: Math.round(wallNet * 10) / 10,
      confidence,
    },
    totals: {
      wallNet: Math.round(wallNet * 10) / 10,
      balcony: Math.round(sumBy("BALCONY") * 10) / 10,
      pillar: Math.round(sumBy("PILLAR") * 10) / 10,
      parapet: Math.round(sumBy("PARAPET") * 10) / 10,
      gate: Math.round(sumBy("GATE") * 10) / 10,
      roofEdge: Math.round(sumBy("ROOF_EDGE") * 10) / 10,
      windowArea: Math.round(sumBy("WINDOW") * 10) / 10,
      doorArea: Math.round(sumBy("DOOR") * 10) / 10,
    },
  };
}
