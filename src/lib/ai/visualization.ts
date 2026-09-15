// VisualizationService — generates structure-preserved redesigned images of the
// user's ACTUAL house using image-edit (inpainting-style conditioning on the
// original photo). Isolated behind this service; provider swappable.

import { getZAI, visualizationModel } from "./provider";
import { visualizationPrompt, type VisualizationPromptInput } from "./prompts";
import { createLogger } from "../logger";

const log = createLogger("visualization");

// Supported output sizes for the image editing model (w x h)
type EditSize = "1024x1024" | "768x1344" | "864x1152" | "1344x768" | "1152x864" | "1440x720" | "720x1440";
const SUPPORTED_SIZES: Array<[number, number, EditSize]> = [
  [1024, 1024, "1024x1024"],
  [1152, 864, "1152x864"],
  [864, 1152, "864x1152"],
  [1344, 768, "1344x768"],
  [768, 1344, "768x1344"],
  [1440, 720, "1440x720"],
  [720, 1440, "720x1440"],
];

export function pickSize(width: number, height: number): EditSize {
  const target = width / height;
  let best = SUPPORTED_SIZES[0];
  let bestDiff = Infinity;
  for (const entry of SUPPORTED_SIZES) {
    const diff = Math.abs(entry[0] / entry[1] - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = entry;
    }
  }
  return best[2];
}

export class VisualizationError extends Error {
  userMessage: string;
  constructor(userMessage: string, detail?: string) {
    super(detail || userMessage);
    this.userMessage = userMessage;
  }
}

export interface VisualizationResult {
  imageBuffer: Buffer;
  promptUsed: string;
}

export async function generateVisualization(opts: {
  originalBuffer: Buffer;
  mimeType: string;
  input: VisualizationPromptInput;
  width: number;
  height: number;
  onProgress?: (label: string) => void;
}): Promise<VisualizationResult> {
  const { originalBuffer, mimeType, input, width, height, onProgress } = opts;
  const prompt = visualizationPrompt(input);
  const dataUrl = `data:${mimeType};base64,${originalBuffer.toString("base64")}`;

  onProgress?.("Preparing surface map");
  const size = pickSize(width, height);

  try {
    const zai = await getZAI();
    onProgress?.("Applying materials");
    // NOTE: the backend API expects `images: [{url}]` (image_to_image task),
    // even though the SDK's TS type says `image`. Cast to bypass the stale type.
    const response = await zai.images.generations.edit({
      prompt,
      images: [{ url: dataUrl }],
      size,
      model: visualizationModel(),
    } as unknown as Parameters<typeof zai.images.generations.edit>[0]);
    const base64 = response?.data?.[0]?.base64;
    if (!base64) {
      throw new VisualizationError(
        "The AI image service returned an empty result. Your design is safe — please try generating again.",
        "empty base64 in response"
      );
    }
    onProgress?.("Finalizing image");
    const imageBuffer = Buffer.from(base64, "base64");
    if (imageBuffer.length < 5000) {
      throw new VisualizationError(
        "The generated image looks invalid. Please try again — your design is safe.",
        `suspiciously small image: ${imageBuffer.length} bytes`
      );
    }
    return { imageBuffer, promptUsed: prompt };
  } catch (err) {
    if (err instanceof VisualizationError) throw err;
    log.error("visualization failed", { err: err instanceof Error ? err.message : String(err) });
    throw new VisualizationError(
      "We couldn't generate the visualization right now. Your material choices are saved — please retry in a moment.",
      err instanceof Error ? err.message : String(err)
    );
  }
}
