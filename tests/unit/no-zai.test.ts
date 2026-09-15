import { describe, test, expect } from "../test-helper";
import { readdir, readFile, stat } from "fs/promises";
import { join } from "path";

describe("P0-1 Verification: Complete Z-AI / GLM / CogView Removal", () => {
  async function scanFiles(dir: string, fileList: string[] = []): Promise<string[]> {
    const entries = await readdir(dir);
    for (const entry of entries) {
      if (
        entry === "node_modules" ||
        entry === ".git" ||
        entry === ".next" ||
        entry === "dist" ||
        entry === ".system_generated" ||
        entry === "brain"
      ) {
        continue;
      }
      const fullPath = join(dir, entry);
      const s = await stat(fullPath);
      if (s.isDirectory()) {
        await scanFiles(fullPath, fileList);
      } else if (/\.(ts|tsx|js|mjs|json|md)$/.test(entry) && !entry.endsWith("no-zai.test.ts")) {
        fileList.push(fullPath);
      }
    }
    return fileList;
  }

  test("package.json does not contain z-ai-web-dev-sdk", async () => {
    const pkg = JSON.parse(await readFile("package.json", "utf-8"));
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    expect("z-ai-web-dev-sdk" in deps).toBe(false);
  });

  test("zero source files in src/ import or reference z-ai-web-dev-sdk", async () => {
    const srcFiles = await scanFiles("src");
    for (const file of srcFiles) {
      const content = await readFile(file, "utf-8");
      expect(content.includes("z-ai-web-dev-sdk")).toBe(false);
      expect(content.includes("ZAI.create")).toBe(false);
      expect(content.includes("getZAI")).toBe(false);
    }
  });

  test("zero source files reference cogview or glm models", async () => {
    const srcFiles = await scanFiles("src");
    for (const file of srcFiles) {
      const content = await readFile(file, "utf-8");
      expect(content.includes("cogview-4")).toBe(false);
      expect(content.includes("glm-4.5v")).toBe(false);
    }
  });
});
