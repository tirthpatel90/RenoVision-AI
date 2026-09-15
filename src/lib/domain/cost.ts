// CostEstimationService — transparent cost math.
//   Material Cost = Final Quantity × Material Rate
//   Labor Cost    = Final Quantity × Labor Rate   (per_unit basis)
//                 | Area × Labor Rate             (per_sqft basis)
//                 | Length × Labor Rate           (per_rft basis)
//   Category Total = Σ (Material + Labor)
//   Grand Total = Σ Category Totals
// Low/Expected/High ranges are explicit, documented assumptions — never
// presented as guaranteed prices. Integer paise arithmetic internally.

import { mulMoney, sumPaise, toRupees, roundMoney } from "../money";
import type { Confidence } from "./measurement";

export interface CostInputItem {
  regionId: string;
  regionLabel: string;
  regionType: string;
  materialId: string;
  materialName: string;
  materialCategory: string;
  surfaceAreaSqft: number;
  lengthFt?: number;
  isLinear: boolean;
  finalQuantity: number;
  unit: string;
  materialRate: number; // INR per unit
  laborRate: number; // INR per labor basis unit
  laborBasis: "per_unit" | "per_sqft" | "per_rft";
  wastagePercent: number;
  confidence: Confidence;
}

export interface CostResultItem extends CostInputItem {
  materialCost: number;
  laborCost: number;
  subtotal: number;
  formulaNote: string;
}

export interface CostResult {
  items: CostResultItem[];
  categoryTotals: Array<{
    category: string;
    materialCost: number;
    laborCost: number;
    subtotal: number;
    itemCount: number;
  }>;
  totalMaterialCost: number;
  totalLaborCost: number;
  grandTotal: number;
  lowEstimate: number;
  highEstimate: number;
  totalArea: number;
  assumptions: string[];
}

const LOW_PCT = Number(process.env.ESTIMATE_LOW_PCT ?? 10);
const HIGH_PCT = Number(process.env.ESTIMATE_HIGH_PCT ?? 15);

export function calculateCost(items: CostInputItem[]): CostResult {
  const resultItems: CostResultItem[] = items.map((it) => {
    if (it.materialRate < 0 || it.laborRate < 0) {
      throw new Error("Rates can't be negative.");
    }
    const materialCostPaise = mulMoney(it.finalQuantity, it.materialRate);
    let laborCostPaise: number;
    let laborNote: string;
    switch (it.laborBasis) {
      case "per_sqft":
        laborCostPaise = mulMoney(it.surfaceAreaSqft, it.laborRate);
        laborNote = `${Math.round(it.surfaceAreaSqft)} sq.ft × ₹${it.laborRate}/sq.ft`;
        break;
      case "per_rft":
        laborCostPaise = mulMoney(it.lengthFt ?? 0, it.laborRate);
        laborNote = `${it.lengthFt ?? 0} r.ft × ₹${it.laborRate}/r.ft`;
        break;
      default:
        laborCostPaise = mulMoney(it.finalQuantity, it.laborRate);
        laborNote = `${it.finalQuantity} ${it.unit} × ₹${it.laborRate}`;
    }
    const subtotalPaise = sumPaise(materialCostPaise, laborCostPaise);
    return {
      ...it,
      materialCost: toRupees(materialCostPaise),
      laborCost: toRupees(laborCostPaise),
      subtotal: toRupees(subtotalPaise),
      formulaNote: `${it.finalQuantity} ${it.unit} × ₹${it.materialRate} + labor (${laborNote})`,
    };
  });

  // category totals
  const byCategory = new Map<string, { materialCost: number; laborCost: number; subtotal: number; itemCount: number }>();
  for (const it of resultItems) {
    const cur = byCategory.get(it.materialCategory) ?? { materialCost: 0, laborCost: 0, subtotal: 0, itemCount: 0 };
    cur.materialCost = roundMoney(cur.materialCost + it.materialCost);
    cur.laborCost = roundMoney(cur.laborCost + it.laborCost);
    cur.subtotal = roundMoney(cur.subtotal + it.subtotal);
    cur.itemCount += 1;
    byCategory.set(it.materialCategory, cur);
  }

  const totalMaterial = resultItems.reduce((s, i) => s + Math.round(i.materialCost * 100), 0);
  const totalLabor = resultItems.reduce((s, i) => s + Math.round(i.laborCost * 100), 0);
  const grand = totalMaterial + totalLabor;

  const totalArea = resultItems.filter((i) => !i.isLinear).reduce((s, i) => s + i.surfaceAreaSqft, 0);

  const assumptions = [
    `Cost range assumes −${LOW_PCT}% (favorable rates) to +${HIGH_PCT}% (market variation) around the expected estimate.`,
    "Labor rates assume typical metropolitan Indian contractor rates; local rates vary.",
    "Estimates exclude scaffolding, structural repairs, plumbing, electrical and interior work.",
    "Final prices depend on market conditions, location and contractor quotations — always verify with local suppliers.",
  ];

  return {
    items: resultItems,
    categoryTotals: Array.from(byCategory.entries()).map(([category, v]) => ({ category, ...v })),
    totalMaterialCost: toRupees(totalMaterial),
    totalLaborCost: toRupees(totalLabor),
    grandTotal: toRupees(grand),
    lowEstimate: roundMoney(toRupees(grand) * (1 - LOW_PCT / 100)),
    highEstimate: roundMoney(toRupees(grand) * (1 + HIGH_PCT / 100)),
    totalArea: Math.round(totalArea * 10) / 10,
    assumptions,
  };
}
