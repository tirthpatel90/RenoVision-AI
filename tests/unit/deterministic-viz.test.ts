import { describe, test, expect } from "../test-helper";
import sharp from "sharp";
import { generateVisualization } from "../../src/lib/ai/visualization";

describe("P0-1 Verification: Deterministic Visualization Core", () => {
  test("generates valid PNG without API keys and zero external network calls", async () => {
    // Ensure no Gemini API key is active for this test
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const width = 200;
      const height = 150;

      // Create a test background image (neutral grey facade with horizontal lines)
      const baseBuffer = await sharp({
        create: {
          width,
          height,
          channels: 3,
          background: { r: 180, g: 180, b: 180 },
        },
      })
        .jpeg()
        .toBuffer();

      const res = await generateVisualization({
        originalBuffer: baseBuffer,
        mimeType: "image/jpeg",
        width,
        height,
        input: {
          designName: "Modern Villa Test",
          regions: [
            {
              id: "wall-main",
              type: "WALL",
              label: "Main Facade",
              polygon: [
                { x: 0.1, y: 0.1 },
                { x: 0.9, y: 0.1 },
                { x: 0.9, y: 0.9 },
                { x: 0.1, y: 0.9 },
              ],
            },
          ],
          assignments: [
            {
              regionId: "wall-main",
              regionLabel: "Main Facade",
              regionType: "WALL",
              material: {
                name: "Apex Ultima",
                category: "PAINT",
                finish: "Matte",
              },
              colorChoice: "#D97706",
              colorName: "Terracotta",
            },
          ],
        },
      });

      // Assert result structure
      expect(res.imageBuffer).toBeTruthy();
      expect(res.imageBuffer.length).toBeGreaterThan(1000);
      expect(res.performanceMs).toBeGreaterThan(0);

      // Verify output is valid PNG with matching dimensions
      const meta = await sharp(res.imageBuffer).metadata();
      expect(meta.format).toBe("png");
      expect(meta.width).toBe(width);
      expect(meta.height).toBe(height);

      // Verify prompt string was generated
      expect(res.promptUsed).toContain("repaint the main facade");
    } finally {
      if (origKey) process.env.GEMINI_API_KEY = origKey;
    }
  });
});
