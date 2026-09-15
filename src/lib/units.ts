// Unit conversion utilities. Internally the system works in:
//   area: sq.ft | length: ft | volume: L | mass: kg | count: pieces/boxes
// All conversions are exact factors.

export const FT_PER_M = 3.280839895;
export const SQFT_PER_SQM = FT_PER_M * FT_PER_M; // 10.76391042

export function sqmToSqft(sqm: number): number {
  return sqm * SQFT_PER_SQM;
}

export function sqftToSqm(sqft: number): number {
  return sqft / SQFT_PER_SQM;
}

export function mToFt(m: number): number {
  return m * FT_PER_M;
}

export function ftToM(ft: number): number {
  return ft / FT_PER_M;
}

export function areaInUnit(sqft: number, unit: "sq.ft" | "sq.m"): number {
  return unit === "sq.m" ? sqftToSqm(sqft) : sqft;
}

export function lengthInUnit(ft: number, unit: "ft" | "m"): number {
  return unit === "m" ? ftToM(ft) : ft;
}

export function formatArea(sqft: number): string {
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(sqft))} sq.ft`;
}

export function formatLength(ft: number): string {
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(ft)} ft`;
}

/** Estimate railing length (running ft) from a polygon area + typical railing height (3 ft). */
export function railingLengthFromPolygonArea(areaSqft: number, railingHeightFt = 3): number {
  // A railing covers a strip of `railingHeightFt` height along its run.
  return areaSqft / railingHeightFt;
}

export const UNIT_LABELS: Record<string, string> = {
  "sq.ft": "sq.ft",
  "sq.m": "sq.m",
  ft: "ft",
  m: "m",
  L: "litre",
  kg: "kg",
  box: "box",
  piece: "piece",
  "r.ft": "running ft",
};
