import { describe, test, expect } from "../test-helper";
import sharp from "sharp";
import { composeDeterministicVisualization } from "../../src/lib/imaging/composer";

describe("P0-1 Verification: Protected Openings & Unassigned Area Immutability", () => {
  test("protected window inside wall is subtracted at mask level and remains 100% untouched", async () => {
    const width = 200;
    const height = 200;

    // Create a base image with distinct colors
    // We'll give the center window area a unique color (e.g., Sky Blue: 135, 206, 235)
    // and surrounding area a grey color (160, 160, 160)
    const rawBase = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        // If inside window coordinates (70..130, 70..130 -> 0.35..0.65)
        if (x >= 70 && x <= 130 && y >= 70 && y <= 130) {
          rawBase[idx] = 135;
          rawBase[idx + 1] = 206;
          rawBase[idx + 2] = 235;
        } else {
          rawBase[idx] = 160;
          rawBase[idx + 1] = 160;
          rawBase[idx + 2] = 160;
        }
        rawBase[idx + 3] = 255;
      }
    }

    const baseBuffer = await sharp(rawBase, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer();

    const wallRegion = {
      id: "wall-1",
      type: "WALL",
      label: "Main Facade",
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    };

    const windowRegion = {
      id: "win-1",
      type: "WINDOW",
      label: "Center Window",
      polygon: [
        { x: 0.35, y: 0.35 },
        { x: 0.65, y: 0.35 },
        { x: 0.65, y: 0.65 },
        { x: 0.35, y: 0.65 },
      ],
    };

    // Assign bright red paint to wall; leave window unassigned
    const { imageBuffer } = await composeDeterministicVisualization({
      originalBuffer: baseBuffer,
      regions: [wallRegion, windowRegion],
      assignments: [
        {
          regionId: "wall-1",
          material: { name: "Red Paint", category: "PAINT", finish: "Matte" },
          colorChoice: "#FF0000",
        },
      ],
    });

    const { data: outPixels } = await sharp(imageBuffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // 1. Center of window (100, 100): must be UNTOUCHED Sky Blue (135, 206, 235)
    const winIdx = (100 * width + 100) * 4;
    expect(outPixels[winIdx]).toBe(135);
    expect(outPixels[winIdx + 1]).toBe(206);
    expect(outPixels[winIdx + 2]).toBe(235);

    // 2. Unassigned outside area (10, 10): must be UNTOUCHED Grey (160, 160, 160)
    const outIdx = (10 * width + 10) * 4;
    expect(outPixels[outIdx]).toBe(160);
    expect(outPixels[outIdx + 1]).toBe(160);
    expect(outPixels[outIdx + 2]).toBe(160);

    // 3. Wall area (50, 100): must be modified with Red paint
    const wallIdx = (100 * width + 50) * 4;
    expect(outPixels[wallIdx]).toBeGreaterThan(180); // high red
    expect(outPixels[wallIdx + 2]).toBeLessThan(60); // low blue
  });

  test("partially overlapping opening is subtracted from wall region", async () => {
    const width = 100;
    const height = 100;

    const baseBuffer = await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 100, g: 100, b: 100 },
      },
    })
      .png()
      .toBuffer();

    // Wall covers left half
    const wall = {
      id: "wall-left",
      type: "WALL",
      label: "Left Wall",
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.6, y: 0.1 },
        { x: 0.6, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    };

    // Door partially overlaps wall right boundary (x: 0.5 to 0.7)
    const door = {
      id: "door-1",
      type: "DOOR",
      label: "Front Door",
      polygon: [
        { x: 0.5, y: 0.4 },
        { x: 0.7, y: 0.4 },
        { x: 0.7, y: 0.9 },
        { x: 0.5, y: 0.9 },
      ],
    };

    const { imageBuffer } = await composeDeterministicVisualization({
      originalBuffer: baseBuffer,
      regions: [wall, door],
      assignments: [
        {
          regionId: "wall-left",
          material: { name: "Green Paint", category: "PAINT", finish: "Matte" },
          colorChoice: "#00FF00",
        },
      ],
    });

    const { data: pixels } = await sharp(imageBuffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Inside door overlap area at (55, 60): must remain original background (100, 100, 100)
    const doorIdx = (60 * width + 55) * 4;
    expect(pixels[doorIdx]).toBe(100);
    expect(pixels[doorIdx + 1]).toBe(100);
    expect(pixels[doorIdx + 2]).toBe(100);

    // Inside wall area at (30, 60): must have Green paint
    const wallIdx = (60 * width + 30) * 4;
    expect(pixels[wallIdx + 1]).toBeGreaterThan(150);
  });
});
