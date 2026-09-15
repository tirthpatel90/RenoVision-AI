// Debug: test the image edit API directly with the sample house
import ZAI from "z-ai-web-dev-sdk";
import { readFile, writeFile } from "fs/promises";

async function main() {
  const zai = await ZAI.create();
  const buf = await readFile("storage/seed/sample-house.jpg");
  const dataUrl = `data:image/jpeg;base64,${buf.toString("base64")}`;
  console.log("image bytes:", buf.length);

  try {
    const response = await zai.images.generations.edit({
      prompt:
        "Photorealistic exterior renovation: repaint the main walls of this exact house in warm white premium paint, install a frameless glass railing on the second floor balcony. Preserve the building's exact geometry, structure, roof shape, window positions and sizes, door positions, balconies and all architectural proportions. Do NOT add floors, change the roofline, move windows or doors. Keep the surrounding environment unchanged. Professional architectural photograph, realistic.",
      images: [{ url: dataUrl }],
      size: "1344x768",
    } as never);
    console.log("response keys:", Object.keys(response ?? {}));
    console.log("data length:", response?.data?.length);
    const b64 = response?.data?.[0]?.base64;
    console.log("base64 length:", b64?.length ?? "none");
    if (b64) {
      await writeFile("storage/seed/test-viz.png", Buffer.from(b64, "base64"));
      console.log("saved storage/seed/test-viz.png");
    }
  } catch (err) {
    console.error("EDIT FAILED:", err instanceof Error ? err.message : err);
  }
}

main();
