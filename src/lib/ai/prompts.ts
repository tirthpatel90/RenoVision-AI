// Prompt templates for the AI pipeline. Kept in one place for tuning.

export const QUALITY_ANALYSIS_PROMPT = `You are an architectural photography reviewer for a renovation planning tool.

Analyze this image for exterior renovation planning suitability.

IMPORTANT: The image may be a real photo, a CGI render, an architectural visualization, or an AI-generated image. ALL of these are valid if they show a building exterior. Do not flag renders or visualizations as "not exterior".

Respond ONLY with a JSON object (no markdown, no extra text):
{
  "isBuilding": true/false,
  "isExterior": true/false,
  "buildingCoverage": 0.0-1.0,
  "obstruction": "none" | "minor" | "moderate" | "severe",
  "perspective": "normal" | "moderate" | "extreme",
  "lighting": "good" | "acceptable" | "poor",
  "notes": "one short sentence in plain English describing overall suitability"
}

Definitions:
- isBuilding: is there a clear building (house/apartment/bungalow/commercial facade) visible as the main subject? Set true for renders, CGI, visualizations too.
- isExterior: is this an exterior/outdoor view of the building facade? Set FALSE only if this is clearly an INTERIOR room/hallway, a floor plan drawing, a satellite map, or has no building at all. A rendered or CGI exterior counts as exterior=true.
- buildingCoverage: rough fraction of frame the building occupies (0.0 to 1.0)
- obstruction: trees/vehicles/people/construction blocking the facade view
- perspective: normal = facing the facade straight on; moderate = some angle; extreme = near-90 degree side view
- lighting: poor = very dark, blown-out highlights, or strong backlighting`;

export function segmentationPrompt(): string {
  return `You are a precise architectural region mapper for exterior facade renovation planning.

Analyze this building photograph and identify every distinct PAINTABLE or RENOVATABLE surface region.

Respond ONLY with valid JSON (no markdown, no extra text):
{
  "detected": true,
  "confidenceNote": "one sentence about detection quality",
  "regions": [
    {
      "type": "WALL" | "WINDOW" | "DOOR" | "BALCONY" | "PILLAR" | "PARAPET" | "GATE" | "ROOF_EDGE",
      "label": "descriptive short label",
      "bbox": [x1, y1, x2, y2],
      "confidence": 0.0-1.0
    }
  ]
}

COORDINATE SYSTEM:
- The image is mapped to a 1000×1000 grid regardless of actual dimensions.
- x=0 is left edge, x=1000 is right edge. y=0 is top, y=1000 is bottom.
- [x1, y1, x2, y2] = [left, top, right, bottom]

CRITICAL RULES — READ CAREFULLY:
1. BOUNDING BOXES MUST NOT OVERLAP. Each pixel of the facade belongs to exactly ONE region.
   - A WALL bbox must be SHRUNK to EXCLUDE all windows and doors within it. The wall bbox edges must stop exactly where a window or door begins.
   - DO NOT wrap a large wall box around the whole facade if there are windows in it.
2. Each WINDOW is its own separate small bbox tightly fitted to that window opening only.
3. Each DOOR is its own separate small bbox tightly fitted to that door opening only.
4. If there are multiple distinct wall surfaces (e.g., main wall vs side wall vs parapet band), give each its own bbox.
5. A BALCONY region covers only the balcony slab/railing area — do NOT include windows above or below.
6. PILLAR regions cover just the column footprint — narrow vertical bbox for each column.
7. PARAPET is the short wall band at the roofline. ROOF_EDGE is the visible overhang band.
8. Min bbox size: 20×20 units. Ignore tiny decorative elements under 15 units wide.
9. Max 14 regions total. Prioritize walls (largest surfaces) first, then openings, then details.
10. Do NOT invent regions that are not clearly visible.

WALL REGION STRATEGY (most important):
- Look at the largest uninterrupted painted/plastered surfaces.
- Split the main facade wall into sections separated by windows/doors: e.g. "Left Wall Section", "Right Wall Section", "Wall Above Windows", "Wall Between Windows".
- Each section gets its own bbox that covers only the actual wall plaster, not the window area.

QUALITY OVER QUANTITY. It is better to have 5 accurate regions than 14 inaccurate overlapping ones.`;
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
