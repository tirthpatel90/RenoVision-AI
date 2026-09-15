// Client-safe formatting helpers (pure functions, no node deps).

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function formatINR(rupees: number | null | undefined): string {
  if (rupees == null) return "—";
  return inr0.format(Math.round(rupees));
}

export function formatINRShort(rupees: number): string {
  const v = Math.abs(rupees);
  if (v >= 1_00_00_000) return `₹${(rupees / 1_00_00_000).toFixed(1)}Cr`;
  if (v >= 1_00_000) return `₹${(rupees / 1_00_000).toFixed(1)}L`;
  if (v >= 1_000) return `₹${(rupees / 1_000).toFixed(1)}K`;
  return formatINR(rupees);
}

export function formatNumber(n: number, digits = 0): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(n);
}

export function formatArea(sqft: number | null | undefined): string {
  if (sqft == null) return "—";
  return `${formatNumber(sqft)} sq.ft`;
}

export function timeAgo(date: string | Date): string {
  const then = new Date(date).getTime();
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export const CATEGORY_LABELS: Record<string, string> = {
  PAINT: "Paint",
  STONE_CLADDING: "Stone Cladding",
  TILES: "Tiles",
  TEXTURE: "Texture Finish",
  GLASS_RAILING: "Glass Railing",
  METAL_RAILING: "Metal Railing",
  PANELS: "Panels",
};

export const CATEGORY_ORDER = ["PAINT", "STONE_CLADDING", "TILES", "TEXTURE", "GLASS_RAILING", "METAL_RAILING", "PANELS"];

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
  WALL: "#D97706",
  WINDOW: "#0D9488",
  DOOR: "#7C3AED",
  BALCONY: "#DC2626",
  PILLAR: "#4D7C0F",
  PARAPET: "#BE185D",
  GATE: "#B45309",
  ROOF_EDGE: "#334155",
};

export const CONFIDENCE_LABELS: Record<string, string> = {
  HIGH: "High",
  MODERATE: "Moderate",
  LOW: "Low",
};

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  UPLOADED: "Photo uploaded",
  ANALYZING: "Analyzing",
  ANALYZED: "Analyzed",
  DESIGNING: "Designing",
  GENERATING: "Generating",
  GENERATED: "Visualization ready",
  ESTIMATED: "Estimated",
  COMPLETED: "Completed",
  FAILED: "Needs attention",
};

/** Map project status to the step the user should resume at. */
export function statusToStep(status: string): string {
  switch (status) {
    case "DRAFT":
      return "upload";
    case "UPLOADED":
      return "analyze";
    case "ANALYZING":
    case "ANALYZED":
      return "regions";
    case "DESIGNING":
      return "design";
    case "GENERATING":
    case "GENERATED":
      return "visualize";
    case "ESTIMATED":
    case "COMPLETED":
      return "estimate";
    default:
      return "upload";
  }
}

export const WIZARD_STEPS = [
  { key: "upload", label: "Upload", hint: "Add your house photo" },
  { key: "analyze", label: "Photo Check", hint: "Quality analysis" },
  { key: "regions", label: "Region Map", hint: "Review detected areas" },
  { key: "design", label: "Design Studio", hint: "Assign materials" },
  { key: "visualize", label: "Visualize", hint: "AI redesign" },
  { key: "measure", label: "Measurements", hint: "Surface estimates" },
  { key: "estimate", label: "Estimate", hint: "Quantities & costs" },
  { key: "report", label: "Report", hint: "Download PDF" },
] as const;
