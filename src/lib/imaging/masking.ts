// Masking engine — converts confirmed normalized polygons into pixel-accurate,
// anti-aliased 8-bit alpha masks with hole subtraction for protected openings
// (windows, doors, and unassigned surfaces).

import sharp from "sharp";
import type { Polygon, Point } from "../geometry";
import { pointInPolygon, polygonBBox } from "../geometry";

export interface RegionSpatial {
  id: string;
  type: string;
  label: string;
  polygon: Polygon;
}

/** Converts a Polygon to an SVG path string scaled to image dimensions. */
export function polygonToSvgPath(poly: Polygon, width: number, height: number): string {
  if (!poly || poly.length < 3) return "";
  const pts = poly.map((p) => `${(p.x * width).toFixed(2)},${(p.y * height).toFixed(2)}`);
  return `M ${pts[0]} L ${pts.slice(1).join(" L ")} Z`;
}

/**
 * Builds an SVG containing a mask that renders the outer polygon in white
 * and explicitly subtracts all hole polygons in black.
 * Using SVG <mask> guarantees that overlapping holes never invert.
 */
export function buildMaskSvg(outer: Polygon, holes: Polygon[], width: number, height: number): string {
  const outerPath = polygonToSvgPath(outer, width, height);
  const holePaths = holes
    .map((h) => polygonToSvgPath(h, width, height))
    .filter((d) => d.length > 0)
    .map((d) => `<path d="${d}" fill="black" />`)
    .join("\n      ");

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <mask id="poly-mask">
      <rect width="${width}" height="${height}" fill="black" />
      <path d="${outerPath}" fill="white" />
      ${holePaths}
    </mask>
  </defs>
  <rect width="${width}" height="${height}" fill="white" mask="url(#poly-mask)" />
</svg>`;
}

/**
 * Rasterizes an outer polygon with subtracted holes to an 8-bit greyscale Buffer (width * height bytes).
 * 0 = transparent / excluded (including hole interiors)
 * 255 = fully included
 * 1..254 = anti-aliased edge
 */
export async function renderPolygonMask(
  outer: Polygon,
  holes: Polygon[] = [],
  width: number,
  height: number
): Promise<Buffer> {
  const svg = buildMaskSvg(outer, holes, width, height);
  const { data } = await sharp(Buffer.from(svg))
    .resize(width, height)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

/**
 * Determines whether two polygons potentially overlap by comparing bounding boxes
 * and checking vertex containment.
 */
export function polygonsOverlap(a: Polygon, b: Polygon): boolean {
  const bbA = polygonBBox(a);
  const bbB = polygonBBox(b);

  // Check bbox overlap
  if (bbA.maxX < bbB.minX || bbA.minX > bbB.maxX || bbA.maxY < bbB.minY || bbA.minY > bbB.maxY) {
    return false;
  }

  // Check if any vertex of b is inside a or vice versa
  for (const p of b) {
    if (pointInPolygon(p, a)) return true;
  }
  for (const p of a) {
    if (pointInPolygon(p, b)) return true;
  }

  // Check center point
  const centerB: Point = { x: (bbB.minX + bbB.maxX) / 2, y: (bbB.minY + bbB.maxY) / 2 };
  if (pointInPolygon(centerB, a)) return true;

  return false;
}

/**
 * Protected region types that must NEVER have materials applied from a parent wall.
 * Even if a wall polygon surrounds them, they must be punched out as holes.
 */
export const PROTECTED_OPENING_TYPES = new Set(["WINDOW", "DOOR", "ROOF_EDGE", "GATE"]);

/**
 * Finds all holes that must be subtracted from an assigned region:
 * 1. Any protected opening (WINDOW, DOOR, etc.) that overlaps this region.
 * 2. Any other region that lies inside this region and has a distinct assignment.
 */
export function findHolesForRegion(
  target: RegionSpatial,
  allRegions: RegionSpatial[],
  assignedRegionIds: Set<string>
): Polygon[] {
  const holes: Polygon[] = [];

  for (const other of allRegions) {
    if (other.id === target.id) continue;

    const isProtected = PROTECTED_OPENING_TYPES.has(other.type.toUpperCase());
    const isDifferentAssigned = assignedRegionIds.has(other.id);
    const isUnassignedChild = !assignedRegionIds.has(other.id);

    // If it's a protected opening, or an unassigned feature, or a different assigned region inside this one:
    if (isProtected || isUnassignedChild || isDifferentAssigned) {
      if (polygonsOverlap(target.polygon, other.polygon)) {
        // Only punch out if other is smaller than target (it is an opening or child feature, not a parent container)
        const bbTarget = polygonBBox(target.polygon);
        const bbOther = polygonBBox(other.polygon);
        const areaTarget = bbTarget.width * bbTarget.height;
        const areaOther = bbOther.width * bbOther.height;

        if (areaOther < areaTarget || isProtected) {
          holes.push(other.polygon);
        }
      }
    }
  }

  return holes;
}
