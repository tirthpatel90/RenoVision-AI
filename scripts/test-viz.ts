// Test script: test the deterministic visualization engine directly with sample data
import { readFile, writeFile } from "fs/promises";
import { composeDeterministicVisualization } from "../src/lib/imaging/composer";

async function main() {
  const buf = await readFile("storage/seed/sample-house.jpg");
  console.log("original image bytes:", buf.length);

  const res = await composeDeterministicVisualization({
    originalBuffer: buf,
    regions: [
      {
        id: "wall-1",
        type: "WALL",
        label: "Main Facade",
        polygon: [
          { x: 0.15, y: 0.2 },
          { x: 0.85, y: 0.2 },
          { x: 0.85, y: 0.85 },
          { x: 0.15, y: 0.85 },
        ],
      },
      {
        id: "window-1",
        type: "WINDOW",
        label: "Center Window",
        polygon: [
          { x: 0.35, y: 0.35 },
          { x: 0.65, y: 0.35 },
          { x: 0.65, y: 0.65 },
          { x: 0.35, y: 0.65 },
        ],
      },
    ],
    assignments: [
      {
        regionId: "wall-1",
        material: {
          name: "Apex Ultima",
          category: "PAINT",
          finish: "Matte",
        },
        colorChoice: "#D97706", // Terracotta
      },
    ],
  });

  console.log(`Rendered in ${res.performanceMs}ms, output bytes: ${res.imageBuffer.length}`);
  await writeFile("storage/seed/test-viz.png", res.imageBuffer);
  console.log("saved storage/seed/test-viz.png");
}

main().catch(console.error);
