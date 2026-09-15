// Currency-safe arithmetic. All internal money math is done in integer paise
// (1 INR = 100 paise) to avoid floating point drift; results are rounded
// consistently to 2 decimals. The backend is the single source of truth.

export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** Multiply quantity by rate safely → paise */
export function mulMoney(quantity: number, rate: number): number {
  return Math.round(quantity * rate * 100);
}

/** Sum paise values */
export function sumPaise(...values: number[]): number {
  return values.reduce((a, b) => a + Math.round(b), 0);
}

/** Round a money value to 2 decimals (rupees) */
export function roundMoney(rupees: number): number {
  return Math.round(rupees * 100) / 100;
}

/** Round quantity to sensible precision by unit type */
export function roundQuantity(qty: number, unit: string): number {
  switch (unit) {
    case "L":
    case "kg":
      return Math.round(qty * 100) / 100;
    case "box":
    case "piece":
      return Math.ceil(qty * 100) / 100;
    default:
      return Math.round(qty * 10) / 10;
  }
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrFormatterPrecise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(rupees: number, precise = false): string {
  return precise ? inrFormatterPrecise.format(rupees) : inrFormatter.format(Math.round(rupees));
}

/** Indian short form: 3,21,000 → ₹3.2L ; 42,00,000 → ₹42L ; 1,20,00,000 → ₹1.2Cr */
export function formatINRShort(rupees: number): string {
  const v = Math.abs(rupees);
  if (v >= 1_00_00_000) return `₹${(rupees / 1_00_00_000).toFixed(rupees % 1_00_00_000 === 0 ? 0 : 1)}Cr`;
  if (v >= 1_00_000) return `₹${(rupees / 1_00_000).toFixed(rupees % 1_00_000 === 0 ? 0 : 1)}L`;
  if (v >= 1_000) return `₹${(rupees / 1_000).toFixed(rupees % 1_000 === 0 ? 0 : 1)}K`;
  return formatINR(rupees);
}
