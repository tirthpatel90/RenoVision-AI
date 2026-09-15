// Unit tests for the calculation engines (pure domain logic).
// Run: bun test tests/unit/engines.test.ts

import { describe, test, expect } from "../test-helper";
import { polygonArea, polygonBBox, pointInPolygon, validatePolygon } from "../../src/lib/geometry";
import { toPaise, toRupees, mulMoney, roundMoney, formatINR } from "../../src/lib/money";
import { sqmToSqft, sqftToSqm, mToFt, ftToM, railingLengthFromPolygonArea } from "../../src/lib/units";
import { computeMeasurements } from "../../src/lib/domain/measurement";
import { calculateQuantity, QuantityValidationError } from "../../src/lib/domain/quantity";
import { calculateCost } from "../../src/lib/domain/cost";
import { canTransitionProject, canTransitionDesign } from "../../src/lib/stateMachine";

// ================= GEOMETRY =================

describe("geometry", () => {
  test("polygonArea: full image square = 1 (normalized units)", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    expect(polygonArea(square)).toBe(1);
  });

  test("polygonArea: half image", () => {
    const half = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.5, y: 1 },
      { x: 0, y: 1 },
    ];
    expect(polygonArea(half)).toBeCloseTo(0.5, 10);
  });

  test("polygonArea: triangle", () => {
    const tri = [
      { x: 0, y: 0 },
      { x: 0.4, y: 0 },
      { x: 0, y: 0.5 },
    ];
    expect(polygonArea(tri)).toBeCloseTo(0.1, 10);
  });

  test("polygonBBox computes width/height", () => {
    const bb = polygonBBox([
      { x: 0.2, y: 0.3 },
      { x: 0.8, y: 0.3 },
      { x: 0.8, y: 0.7 },
      { x: 0.2, y: 0.7 },
    ]);
    expect(bb.width).toBeCloseTo(0.6, 10);
    expect(bb.height).toBeCloseTo(0.4, 10);
  });

  test("pointInPolygon basic", () => {
    const square = [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ];
    expect(pointInPolygon({ x: 0.5, y: 0.5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 0.1, y: 0.5 }, square)).toBe(false);
  });

  test("validatePolygon rejects degenerate shapes", () => {
    expect(validatePolygon([{ x: 0, y: 0 }, { x: 1, y: 1 }]).ok).toBe(false);
    expect(validatePolygon([]).ok).toBe(false);
    const tooSmall = [
      { x: 0.5, y: 0.5 },
      { x: 0.51, y: 0.5 },
      { x: 0.5, y: 0.51 },
    ];
    expect(validatePolygon(tooSmall).ok).toBe(false);
    const outOfBounds = [
      { x: -0.5, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: -0.5, y: 0.8 },
    ];
    expect(validatePolygon(outOfBounds).ok).toBe(false);
  });
});

// ================= MONEY =================

describe("money (integer paise arithmetic)", () => {
  test("toPaise / toRupees roundtrip", () => {
    expect(toRupees(toPaise(123.45))).toBe(123.45);
    expect(toPaise(0.1 + 0.2)).toBe(30); // 0.30000000000000004 -> 30 paise
  });

  test("mulMoney avoids float drift", () => {
    expect(mulMoney(0.1, 3)).toBe(30);
    expect(mulMoney(19.4, 250)).toBe(485000); // 4850.00
  });

  test("roundMoney consistent 2 decimals", () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(10.004)).toBe(10);
  });

  test("formatINR indian grouping", () => {
    expect(formatINR(321000)).toContain("3,21,000");
  });
});

// ================= UNITS =================

describe("units", () => {
  test("sqm <-> sqft", () => {
    expect(sqmToSqft(10)).toBeCloseTo(107.639, 2);
    expect(sqftToSqm(sqmToSqft(10))).toBeCloseTo(10, 8);
  });
  test("m <-> ft", () => {
    expect(mToFt(10)).toBeCloseTo(32.808, 2);
    expect(ftToM(mToFt(10))).toBeCloseTo(10, 8);
  });
  test("railing length from strip area", () => {
    expect(railingLengthFromPolygonArea(60, 3)).toBeCloseTo(20, 6);
  });
});

// ================= MEASUREMENT =================

describe("measurement engine", () => {
  const wall = {
    id: "w1",
    type: "WALL",
    label: "Main Wall",
    accepted: true,
    polygon: [
      { x: 0.1, y: 0.2 },
      { x: 0.9, y: 0.2 },
      { x: 0.9, y: 0.8 },
      { x: 0.1, y: 0.8 },
    ],
    areaRatio: 0.48,
  };
  const door = {
    id: "d1",
    type: "DOOR",
    label: "Main Door",
    accepted: true,
    polygon: [
      { x: 0.45, y: 0.5 },
      { x: 0.55, y: 0.5 },
      { x: 0.55, y: 0.8 },
      { x: 0.45, y: 0.8 },
    ],
    areaRatio: 0.03,
  };

  test("user reference drives scale and HIGH confidence; openings deducted", () => {
    const result = computeMeasurements({
      regions: [wall, door],
      imageWidth: 1000,
      imageHeight: 1000,
      reference: { referenceType: "DOOR", refRegionId: "d1", refWidthFt: 3.5, refHeightFt: 7 },
    });
    expect(result.confidence).toBe("HIGH");
    expect(result.referenceUsed?.auto).toBe(false);
    const sx = 3.5 / 100; // door 100px wide
    const sy = 7 / 300; // door 300px tall
    const wallGross = 0.48 * 1000 * sx * 1000 * sy;
    const doorArea = 0.03 * 1000 * sx * 1000 * sy;
    expect(result.wall.gross).toBeCloseTo(wallGross, 0);
    expect(result.wall.openings).toBeGreaterThan(0);
    expect(result.wall.net).toBeCloseTo(wallGross - doorArea, 0);
  });

  test("auto door reference gives MODERATE confidence", () => {
    const result = computeMeasurements({
      regions: [wall, door],
      imageWidth: 1000,
      imageHeight: 1000,
      reference: null,
    });
    expect(result.confidence).toBe("MODERATE");
    expect(result.referenceUsed?.auto).toBe(true);
    expect(result.referenceUsed?.type).toBe("DOOR");
  });

  test("no door, no reference -> LOW confidence + facade assumption", () => {
    const result = computeMeasurements({
      regions: [wall],
      imageWidth: 1000,
      imageHeight: 1000,
      reference: null,
    });
    expect(result.confidence).toBe("LOW");
    expect(result.referenceUsed?.type).toBe("FACADE_WIDTH");
  });

  test("rejected regions are excluded", () => {
    const result = computeMeasurements({
      regions: [wall, { ...door, accepted: false }],
      imageWidth: 1000,
      imageHeight: 1000,
      reference: { referenceType: "DOOR", refRegionId: "d1", refWidthFt: 3.5, refHeightFt: 7 },
    });
    // door rejected -> cannot be used as reference -> facade assumption
    expect(result.confidence).toBe("LOW");
  });
});

// ================= QUANTITY =================

describe("quantity engine", () => {
  test("paint: area / coverage + wastage", () => {
    const q = calculateQuantity({ surfaceAreaSqft: 1300, category: "PAINT", coverage: 130, wastagePercent: 5 });
    expect(q.baseQuantity).toBeCloseTo(10, 3); // 1300/130 = 10 L
    expect(q.wastageQuantity).toBeCloseTo(0.5, 3);
    expect(q.finalQuantity).toBeCloseTo(10.5, 2);
    expect(q.unit).toBe("L");
    expect(q.isLinear).toBe(false);
  });

  test("tiles: boxes with wastage", () => {
    const q = calculateQuantity({ surfaceAreaSqft: 155, category: "TILES", coverage: 15.5, wastagePercent: 10 });
    expect(q.baseQuantity).toBeCloseTo(10, 3);
    expect(q.finalQuantity).toBeCloseTo(11, 2);
    expect(q.unit).toBe("box");
  });

  test("stone cladding quantity", () => {
    const q = calculateQuantity({ surfaceAreaSqft: 100, category: "STONE_CLADDING", coverage: 11, wastagePercent: 10 });
    expect(q.baseQuantity).toBeCloseTo(9.0909, 3);
    expect(q.finalQuantity).toBeCloseTo(10, 1);
  });

  test("railing: linear feet + wastage", () => {
    const q = calculateQuantity({ surfaceAreaSqft: 60, lengthFt: 20, category: "GLASS_RAILING", coverage: null, wastagePercent: 5 });
    expect(q.isLinear).toBe(true);
    expect(q.finalQuantity).toBeCloseTo(21, 2);
    expect(q.unit).toBe("r.ft");
  });

  test("texture kg", () => {
    const q = calculateQuantity({ surfaceAreaSqft: 220, category: "TEXTURE", coverage: 22, wastagePercent: 8 });
    expect(q.baseQuantity).toBeCloseTo(10, 3);
    expect(q.finalQuantity).toBeCloseTo(10.8, 2);
    expect(q.unit).toBe("kg");
  });

  test("rejects invalid inputs", () => {
    expect(() => calculateQuantity({ surfaceAreaSqft: 100, category: "PAINT", coverage: 0, wastagePercent: 5 })).toThrow(QuantityValidationError);
    expect(() => calculateQuantity({ surfaceAreaSqft: 0, category: "PAINT", coverage: 100, wastagePercent: 5 })).toThrow(QuantityValidationError);
    expect(() => calculateQuantity({ surfaceAreaSqft: 100, category: "PAINT", coverage: 100, wastagePercent: -5 })).toThrow(QuantityValidationError);
    expect(() => calculateQuantity({ surfaceAreaSqft: 100, category: "PAINT", coverage: 100, wastagePercent: 150 })).toThrow(QuantityValidationError);
    expect(() => calculateQuantity({ surfaceAreaSqft: 0, lengthFt: 0, category: "GLASS_RAILING", coverage: null, wastagePercent: 5 })).toThrow(QuantityValidationError);
  });
});

// ================= COST =================

describe("cost engine", () => {
  const item = {
    regionId: "r1",
    regionLabel: "Main Wall",
    regionType: "WALL",
    materialId: "m1",
    materialName: "Premium Paint",
    materialCategory: "PAINT",
    surfaceAreaSqft: 1300,
    lengthFt: undefined as unknown as number,
    isLinear: false,
    finalQuantity: 10.5,
    unit: "L",
    materialRate: 320,
    laborRate: 12,
    laborBasis: "per_sqft" as const,
    wastagePercent: 5,
    confidence: "HIGH" as const,
  };

  test("material = qty x rate; labor = area x rate (per_sqft)", () => {
    const result = calculateCost([item]);
    expect(result.items[0].materialCost).toBeCloseTo(10.5 * 320, 1); // 3360
    expect(result.items[0].laborCost).toBeCloseTo(1300 * 12, 1); // 15600
    expect(result.items[0].subtotal).toBeCloseTo(3360 + 15600, 1);
    expect(result.grandTotal).toBeCloseTo(18960, 1);
  });

  test("category totals aggregate correctly", () => {
    const item2 = {
      ...item,
      regionId: "r2",
      regionLabel: "Pillar",
      regionType: "PILLAR",
      materialCategory: "STONE_CLADDING",
      finalQuantity: 2.58,
      unit: "box",
      materialRate: 1980,
      laborRate: 45,
      surfaceAreaSqft: 18.7,
    };
    const result = calculateCost([item, item2]);
    expect(result.categoryTotals).toHaveLength(2);
    const paint = result.categoryTotals.find((c) => c.category === "PAINT")!;
    expect(paint.materialCost).toBeCloseTo(3360, 1);
    expect(result.totalMaterialCost).toBeCloseTo(3360 + 2.58 * 1980, 0);
  });

  test("range: low = -10%, high = +15% (defaults)", () => {
    const result = calculateCost([item]);
    expect(result.lowEstimate).toBeCloseTo(result.grandTotal * 0.9, 0);
    expect(result.highEstimate).toBeCloseTo(result.grandTotal * 1.15, 0);
  });

  test("per_rft labor basis uses length", () => {
    const railing = {
      ...item,
      regionId: "r3",
      materialCategory: "GLASS_RAILING",
      isLinear: true,
      finalQuantity: 21,
      lengthFt: 20,
      unit: "r.ft",
      materialRate: 1150,
      laborRate: 250,
      laborBasis: "per_rft" as const,
    };
    const result = calculateCost([railing]);
    expect(result.items[0].materialCost).toBeCloseTo(21 * 1150, 1);
    expect(result.items[0].laborCost).toBeCloseTo(20 * 250, 1); // length x rate, not qty
  });

  test("float-safe totals (no drift)", () => {
    const tricky = { ...item, finalQuantity: 0.1, materialRate: 0.2, surfaceAreaSqft: 0.3, laborRate: 0.7 };
    const result = calculateCost([tricky, tricky, tricky]);
    expect(result.totalMaterialCost).toBeCloseTo(0.06, 2);
    expect(result.totalLaborCost).toBeCloseTo(0.63, 2);
    expect(result.grandTotal).toBeCloseTo(0.69, 2);
  });
});

// ================= STATE MACHINE =================

describe("project state machine", () => {
  test("valid flow", () => {
    expect(canTransitionProject("DRAFT", "UPLOADED")).toBe(true);
    expect(canTransitionProject("UPLOADED", "ANALYZING")).toBe(true);
    expect(canTransitionProject("ANALYZING", "ANALYZED")).toBe(true);
    expect(canTransitionProject("ANALYZED", "DESIGNING")).toBe(true);
    expect(canTransitionProject("GENERATING", "GENERATED")).toBe(true);
    expect(canTransitionProject("GENERATED", "ESTIMATED")).toBe(true);
    expect(canTransitionProject("ESTIMATED", "COMPLETED")).toBe(true);
  });
  test("invalid transitions blocked", () => {
    expect(canTransitionProject("DRAFT", "COMPLETED")).toBe(false);
    expect(canTransitionProject("ANALYZING", "DESIGNING")).toBe(false);
    expect(canTransitionProject("UPLOADED", "GENERATING")).toBe(false);
  });
  test("FAILED is recoverable", () => {
    expect(canTransitionProject("FAILED", "UPLOADED")).toBe(true);
    expect(canTransitionProject("FAILED", "DESIGNING")).toBe(true);
  });
  test("design transitions", () => {
    expect(canTransitionDesign("DRAFT", "READY")).toBe(true);
    expect(canTransitionDesign("GENERATING", "GENERATED")).toBe(true);
    expect(canTransitionDesign("DRAFT", "GENERATED")).toBe(false);
  });
});
