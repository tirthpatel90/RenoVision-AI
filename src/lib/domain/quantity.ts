// QuantityService — pure formulas for material quantities with explicit wastage.
// All formulas live here (backend domain layer), never in UI components.
//
//   Paint:     Net Area ÷ Coverage (per litre)  → + wastage → litres
//   Tiles:     Area ÷ Coverage (per box)        → + wastage → boxes
//   Stone:     Area ÷ Coverage (per box)        → + wastage → boxes/sq.ft
//   Texture:   Area ÷ Coverage (per kg)         → + wastage → kg
//   Panels:    Area ÷ Coverage (per piece)      → + wastage → pieces
//   Railing:   Length (running ft)              → + wastage → r.ft

import { roundQuantity } from "../money";

export interface QuantityInput {
  surfaceAreaSqft: number; // for railings this is ignored
  lengthFt?: number; // for railings
  category: string; // material category
  coverage: number | null; // area covered per unit
  wastagePercent: number;
}

export interface QuantityResult {
  baseQuantity: number;
  wastageQuantity: number;
  finalQuantity: number;
  unit: string;
  isLinear: boolean;
  formulaNote: string;
}

export class QuantityValidationError extends Error {
  userMessage: string;
  constructor(userMessage: string) {
    super(userMessage);
    this.userMessage = userMessage;
  }
}

const RAILING_CATEGORIES = new Set(["GLASS_RAILING", "METAL_RAILING"]);

export function calculateQuantity(input: QuantityInput): QuantityResult {
  const { category, coverage, wastagePercent } = input;

  if (input.surfaceAreaSqft < 0 || (input.lengthFt ?? 0) < 0) {
    throw new QuantityValidationError("Measured areas can't be negative. Please check your region edits.");
  }
  if (wastagePercent < 0 || wastagePercent > 100) {
    throw new QuantityValidationError("Wastage must be between 0% and 100%.");
  }

  const isLinear = RAILING_CATEGORIES.has(category);

  if (isLinear) {
    const length = input.lengthFt ?? 0;
    if (length <= 0) {
      throw new QuantityValidationError("We couldn't estimate a railing length for this region. Try widening the region or contact support.");
    }
    const base = Math.round(length * 100) / 100;
    const wastage = Math.round(base * (wastagePercent / 100) * 100) / 100;
    return {
      baseQuantity: base,
      wastageQuantity: wastage,
      finalQuantity: roundQuantity(base + wastage, "r.ft"),
      unit: "r.ft",
      isLinear: true,
      formulaNote: `Length ${base} r.ft + ${wastagePercent}% wastage`,
    };
  }

  const area = input.surfaceAreaSqft;
  if (area <= 0) {
    throw new QuantityValidationError("This region measures close to zero area. Enlarge it on the region map or remove it.");
  }
  if (!coverage || coverage <= 0) {
    throw new QuantityValidationError("This material's coverage must be greater than zero. Check the coverage value in the rate editor.");
  }

  const base = area / coverage;
  const wastage = base * (wastagePercent / 100);
  const unit = unitForCategory(category);
  return {
    baseQuantity: Math.round(base * 1000) / 1000,
    wastageQuantity: Math.round(wastage * 1000) / 1000,
    finalQuantity: roundQuantity(base + wastage, unit),
    unit,
    isLinear: false,
    formulaNote: `${Math.round(area)} sq.ft ÷ ${coverage} sq.ft per ${unitLabel(unit)} + ${wastagePercent}% wastage`,
  };
}

function unitForCategory(category: string): string {
  switch (category) {
    case "PAINT":
      return "L";
    case "TILES":
    case "STONE_CLADDING":
      return "box";
    case "TEXTURE":
      return "kg";
    case "PANELS":
      return "piece";
    default:
      return "sq.ft";
  }
}

function unitLabel(unit: string): string {
  return { L: "litre", box: "box", kg: "kg", piece: "piece", "r.ft": "running ft" }[unit] ?? unit;
}
