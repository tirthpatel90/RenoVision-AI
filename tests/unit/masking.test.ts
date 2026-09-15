import { describe, test, expect } from "../test-helper";
import { renderPolygonMask, findHolesForRegion } from "../../src/lib/imaging/masking";
import type { Polygon } from "../../src/lib/geometry";

describe("P0-1 Verification: Masking Engine & Opening Subtraction", () => {
  test("renderPolygonMask generates correct buffer dimensions", async () => {
    const square: Polygon = [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ];
    const width = 100;
    const height = 100;
    const mask = await renderPolygonMask(square, [], width, height);

    expect(mask.length).toBe(width * height);

    // Center pixel (50, 50) is inside square -> must be 255
    expect(mask[50 * width + 50]).toBe(255);

    // Corner pixel (5, 5) is outside square -> must be 0
    expect(mask[5 * width + 5]).toBe(0);
  });

  test("protected opening is spatially subtracted from parent wall at mask level", async () => {
    // Wall occupies x: 0.1..0.9, y: 0.1..0.9
    const wall: Polygon = [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.1, y: 0.9 },
    ];

    // Window opening occupies x: 0.4..0.6, y: 0.4..0.6
    const windowHole: Polygon = [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.6, y: 0.6 },
      { x: 0.4, y: 0.6 },
    ];

    const width = 100;
    const height = 100;
    const mask = await renderPolygonMask(wall, [windowHole], width, height);

    // Center of window (50, 50) must be 0 (subtracted at mask level)
    expect(mask[50 * width + 50]).toBe(0);

    // Wall area (25, 50) must be 255 (retained)
    expect(mask[50 * width + 25]).toBe(255);

    // Outside wall (5, 50) must be 0
    expect(mask[50 * width + 5]).toBe(0);
  });

  test("multiple overlapping holes do not invert (SVG mask robustness)", async () => {
    const wall: Polygon = [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.1, y: 0.9 },
    ];

    // Two partially overlapping window polygons
    const hole1: Polygon = [
      { x: 0.3, y: 0.3 },
      { x: 0.6, y: 0.3 },
      { x: 0.6, y: 0.6 },
      { x: 0.3, y: 0.6 },
    ];
    const hole2: Polygon = [
      { x: 0.5, y: 0.4 },
      { x: 0.7, y: 0.4 },
      { x: 0.7, y: 0.7 },
      { x: 0.5, y: 0.7 },
    ];

    const width = 100;
    const height = 100;
    const mask = await renderPolygonMask(wall, [hole1, hole2], width, height);

    // Intersection of hole1 and hole2 (55, 50) must still be 0 (no inversion!)
    expect(mask[50 * width + 55]).toBe(0);

    // Center of hole1 only (35, 45) must be 0
    expect(mask[45 * width + 35]).toBe(0);

    // Center of hole2 only (65, 65) must be 0
    expect(mask[65 * width + 65]).toBe(0);

    // Wall area (20, 20) must be 255
    expect(mask[20 * width + 20]).toBe(255);
  });

  test("findHolesForRegion identifies protected openings inside an assigned wall", () => {
    const wall = {
      id: "wall-1",
      type: "WALL",
      label: "Main Wall",
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    };

    const windowOpening = {
      id: "win-1",
      type: "WINDOW",
      label: "Center Window",
      polygon: [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.6 },
        { x: 0.4, y: 0.6 },
      ],
    };

    const doorOpening = {
      id: "door-1",
      type: "DOOR",
      label: "Front Door",
      polygon: [
        { x: 0.7, y: 0.5 },
        { x: 0.85, y: 0.5 },
        { x: 0.85, y: 0.9 },
        { x: 0.7, y: 0.9 },
      ],
    };

    const assignedIds = new Set(["wall-1"]);
    const holes = findHolesForRegion(wall, [wall, windowOpening, doorOpening], assignedIds);

    expect(holes.length).toBe(2);
  });
});
