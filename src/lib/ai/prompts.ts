// Prompt templates for the AI pipeline. Kept in one place for tuning.

export const QUALITY_ANALYSIS_PROMPT = `You are a professional architectural photography reviewer. Analyze this photograph of a residential building exterior for renovation planning purposes.

Respond ONLY with a JSON object (no markdown, no extra text) with this exact structure:
{
  "isBuilding": true/false,
  "isExterior": true/false,
  "buildingCoverage": 0.0-1.0,
  "obstruction": "none" | "minor" | "moderate" | "severe",
  "perspective": "normal" | "moderate" | "extreme",
  "lighting": "good" | "acceptable" | "poor",
  "notes": "one short sentence in plain English describing overall suitability"
}

Guidelines:
- isBuilding: is there a clear residential building (house/bungalow/low-rise apartment) as the main subject?
- isExterior: is this an exterior view (not an interior, not a floor plan, not a render)?
- buildingCoverage: rough fraction of the frame occupied by the building
- obstruction: trees/vehicles/people/wires blocking the facade
- perspective: extreme wide-angle or angled side shots make measurement unreliable
- lighting: very dark, heavily backlit, or blown-out images are poor`;

export function segmentationPrompt(): string {
  return `You are a computer-vision system that maps exterior facades of residential buildings for renovation planning.

Look at this building photograph. Identify the MAJOR visible exterior regions. Respond ONLY with a JSON object (no markdown, no extra text):

{
  "detected": true/false,
  "confidenceNote": "one short sentence",
  "regions": [
    {
      "type": "WALL" | "WINDOW" | "DOOR" | "BALCONY" | "PILLAR" | "PARAPET" | "GATE" | "ROOF_EDGE",
      "label": "short human label e.g. Main Wall, Upper Windows",
      "bbox": [x1, y1, x2, y2],
      "confidence": 0.0-1.0
    }
  ]
}

Rules:
- bbox coordinates are in a 0-1000 grid over the image: [x1, y1, x2, y2] = left, top, right, bottom. x grows right, y grows down. All values within 0-1000.
- Include the MAIN WALLS (largest facade surfaces) first — merge contiguous wall areas into at most 3 wall regions.
- Include each clearly visible WINDOW as its own small region (list up to 8 windows; if there are many small windows, group those that touch).
- Include the main DOOR if visible.
- Include BALCONY areas, PILLARS/columns, PARAPET walls, main GATE, and ROOF_EDGE band only when clearly present.
- confidence: how sure you are (walls typically high, small features lower).
- Keep total regions between 4 and 14. Quality over quantity. Do NOT invent features that are not visible.`;
}

export interface VisualizationPromptInput {
  designName: string;
  assignments: Array<{
    regionLabel: string;
    regionType: string;
    materialName: string;
    materialCategory: string;
    colorName?: string | null;
    colorHex?: string | null;
    finish?: string | null;
  }>;
}

const CATEGORY_PHRASING: Record<string, string> = {
  PAINT: "repaint",
  STONE_CLADDING: "clad",
  TILES: "tile",
  TEXTURE: "apply a textured finish to",
  GLASS_RAILING: "install a frameless glass railing on",
  METAL_RAILING: "install a metal railing on",
  PANELS: "install panel cladding on",
};

export function visualizationPrompt(input: VisualizationPromptInput): string {
  const lines = input.assignments.map((a) => {
    const verb = CATEGORY_PHRASING[a.materialCategory] ?? "renovate";
    const color = a.colorName ? ` in ${a.colorName}` : "";
    const finish = a.finish && a.finish !== "Natural" ? ` with a ${a.finish.toLowerCase()} finish` : "";
    return `- ${verb} the ${a.regionLabel.toLowerCase()} (${a.regionType.toLowerCase()}) with ${a.materialName}${color}${finish}`;
  });

  return `Photorealistic exterior renovation visualization of this exact house.

Apply these renovations to the regions specified:
${lines.join("\n")}

STRICT REQUIREMENTS:
- This is the SAME house: preserve the building's exact geometry, structure, roof shape, window positions and sizes, door positions, balconies, and all architectural proportions.
- Do NOT add floors, change the roofline, move windows/doors, or alter the building silhouette in any way.
- Only change the surface materials, colors and finishes of the regions listed above.
- Keep the surrounding environment (ground, sky, neighboring structures, vegetation, vehicles) completely unchanged.
- Keep lighting and camera angle identical to the original photo.
- ABSOLUTELY NO text, NO labels, NO captions, NO annotations, NO arrows, NO callouts, NO watermarks, NO logos anywhere in the image. The output must be a clean photograph only.
- Result must look like a professional architectural after-renovation photograph, realistic and natural.`;
}

export function recommendMaterialsPrompt(context: string): string {
  return `You are an exterior renovation consultant for residential buildings in India. ${context}

Suggest 3 material combination concepts (each: a short name, a one-line description, and for each of walls / pillars / balcony suggest one material finish). Keep it practical for Indian weather and mid-range budgets. Respond in plain English, max 150 words.`;
}
