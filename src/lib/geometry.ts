// Polygon geometry for region masks. Coordinates are normalized [0..1] image space
// so they survive resizing and remain meaningful across image variants.

export type Point = { x: number; y: number };
export type Polygon = Point[];

export function polygonArea(poly: Polygon): number {
  // Shoelace formula (normalized units)
  if (poly.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

export function polygonBBox(poly: Polygon): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function polygonPerimeter(poly: Polygon): number {
  let per = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    per += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return per;
}

/** Fraction of a polygon that lies inside another (both normalized). Approximate via sampling. */
export function overlapRatio(inner: Polygon, outer: Polygon, samples = 200): number {
  const bb = polygonBBox(inner);
  let inside = 0;
  let total = 0;
  for (let i = 0; i < samples; i++) {
    const x = bb.minX + ((i * 7919) % 1000) / 1000 * bb.width;
    const y = bb.minY + ((i * 104729) % 1000) / 1000 * bb.height;
    if (pointInPolygon({ x, y }, inner)) {
      total++;
      if (pointInPolygon({ x, y }, outer)) inside++;
    }
  }
  return total === 0 ? 0 : inside / total;
}

export function pointInPolygon(pt: Point, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Sanity checks for editable polygons. */
export function validatePolygon(poly: Polygon): { ok: boolean; reason?: string } {
  if (!Array.isArray(poly) || poly.length < 3) return { ok: false, reason: "A region needs at least 3 points." };
  for (const p of poly) {
    if (typeof p.x !== "number" || typeof p.y !== "number" || Number.isNaN(p.x) || Number.isNaN(p.y)) {
      return { ok: false, reason: "Region points must be valid numbers." };
    }
    if (p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02) {
      return { ok: false, reason: "Region points must stay within the image." };
    }
  }
  if (polygonArea(poly) < 0.0004) {
    return { ok: false, reason: "That area is too small to be useful. Try a larger selection." };
  }
  return { ok: true };
}

export const REGION_TYPES = [
  "WALL",
  "WINDOW",
  "DOOR",
  "BALCONY",
  "PILLAR",
  "PARAPET",
  "GATE",
  "ROOF_EDGE",
] as const;

export type RegionType = (typeof REGION_TYPES)[number];

export const REGION_TYPE_LABELS: Record<string, string> = {
  WALL: "Wall",
  WINDOW: "Window",
  DOOR: "Door",
  BALCONY: "Balcony",
  PILLAR: "Pillar / Column",
  PARAPET: "Parapet Wall",
  GATE: "Gate Area",
  ROOF_EDGE: "Roof Edge",
};

export const REGION_TYPE_COLORS: Record<string, string> = {
  WALL: "#D97706", // amber-600
  WINDOW: "#0D9488", // teal-600
  DOOR: "#7C3AED", // violet-600
  BALCONY: "#DC2626", // red-600
  PILLAR: "#4D7C0F", // lime-700
  PARAPET: "#BE185D", // pink-700
  GATE: "#B45309", // amber-700
  ROOF_EDGE: "#334155", // slate-700
};
