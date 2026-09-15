import { describe, test, expect } from "../test-helper";
import sharp from "sharp";
import { composeDeterministicVisualization } from "../../src/lib/imaging/composer";

describe("P0-1 Verification: Authoritative Spatial Boundary Control", () => {
  test("confirmed polygons control material boundaries; adjacent regions do not bleed", async () => {
    const width = 200;
    const height = 100;

    // Create a neutral grey background
    const baseBuffer = await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 180, g: 180, b: 180 },
      },
    })
      .png()
      .toBuffer();

    // Two adjacent regions sharing boundary at x = 0.5 (x = 100px)
    const regionLeft = {
      id: "wall-left",
      type: "WALL",
      label: "Left Wall",
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.5, y: 0.1 },
        { x: 0.5, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    };

    const regionRight = {
      id: "wall-right",
      type: "WALL",
      label: "Right Wall",
      polygon: [
        { x: 0.5, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.5, y: 0.9 },
      ],
    };

    // Contrasting colors:
    // Left: Bright Red (#FF0000)
    // Right: Bright Blue (#0000FF)
    const { imageBuffer } = await composeDeterministicVisualization({
      originalBuffer: baseBuffer,
      regions: [regionLeft, regionRight],
      assignments: [
        {
          regionId: "wall-left",
          material: { name: "Red Paint", category: "PAINT", finish: "Matte" },
          colorChoice: "#FF0000",
        },
        {
          regionId: "wall-right",
          material: { name: "Blue Paint", category: "PAINT", finish: "Matte" },
          colorChoice: "#0000FF",
        },
      ],
    });

    const { data: pixels } = await sharp(imageBuffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Sample inside Left Region at (x: 50, y: 50) -> x = 0.25, y = 0.5
    const leftIdx = (50 * width + 50) * 4;
    const leftR = pixels[leftIdx];
    const leftG = pixels[leftIdx + 1];
    const leftB = pixels[leftIdx + 2];

    // Left must have high Red, very low Blue
    expect(leftR).toBeGreaterThan(150);
    expect(leftB).toBeLessThan(80);

    // Sample inside Right Region at (x: 150, y: 50) -> x = 0.75, y = 0.5
    const rightIdx = (50 * width + 150) * 4;
    const rightR = pixels[rightIdx];
    const rightG = pixels[rightIdx + 1];
    const rightB = pixels[rightIdx + 2];

    // Right must have high Blue, very low Red
    expect(rightB).toBeGreaterThan(150);
    expect(rightR).toBeLessThan(80);

    // Sample outside both regions at (x: 5, y: 50) -> untouched original grey (180, 180, 180)
    const outIdx = (50 * width + 5) * 4;
    const outR = pixels[outIdx];
    const outG = pixels[outIdx + 1];
    const outB = pixels[outIdx + 2];

    expect(outR).toBe(180);
    expect(outG).toBe(180);
    expect(outB).toBe(180);
  });
});
