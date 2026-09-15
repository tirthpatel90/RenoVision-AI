// Integration tests against the running dev server (http://localhost:3000).
// Covers: auth, projects CRUD, catalog, image upload + validation, ownership
// isolation, demo project estimate, and the PDF report pipeline.
// Run: bun test tests/integration/api.test.ts   (dev server must be running)

import { describe, test, expect, beforeAll } from "bun:test";
import { readFile } from "fs/promises";

const BASE = "http://localhost:3000";
const stamp = Date.now().toString(36);
const userA = { name: "Test A", email: `test-a-${stamp}@example.com`, password: "password123" };
const userB = { name: "Test B", email: `test-b-${stamp}@example.com`, password: "password456" };

function makeClient(ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`) {
  let cookie = "";
  return {
    async req(path: string, init: RequestInit = {}): Promise<{ status: number; body: any; headers: Headers }> {
      const res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
          ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
          ...(cookie ? { Cookie: cookie } : {}),
          "X-Forwarded-For": ip,
          ...(init.headers ?? {}),
        },
      });
      const setCookie = res.headers.getSetCookie?.() ?? [];
      for (const c of setCookie) {
        const [pair] = c.split(";");
        if (pair.startsWith("reno_session=")) cookie = pair;
      }
      let body: any = null;
      const ct = res.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) body = await res.json();
      else if (ct.includes("application/pdf")) body = await res.arrayBuffer();
      else if (ct.includes("image/")) body = await res.arrayBuffer();
      else body = await res.text();
      return { status: res.status, body, headers: res.headers };
    },
    get cookie() {
      return cookie;
    },
  };
}

const a = makeClient("10.1.1.100");
const b = makeClient("10.1.1.200");
const demo = makeClient("10.1.1.300");

describe("auth", () => {
  test("register validates input server-side", async () => {
    const res = await a.req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "X", email: "not-an-email", password: "short" }),
    });
    expect([400, 422]).toContain(res.status);
  });

  test("register user A", async () => {
    const res = await a.req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(userA),
    });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(userA.email);
  });

  test("duplicate registration is rejected", async () => {
    const res = await a.req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(userA),
    });
    expect(res.status).toBe(409);
  });

  test("login with wrong password fails (no session leak)", async () => {
    const fresh = makeClient();
    const res = await fresh.req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: userA.email, password: "wrong-password" }),
    });
    expect(res.status).toBe(401);
  });

  test("login user B", async () => {
    const res = await b.req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: userB.email, password: userB.password }),
    });
    // B was never registered — register then login
    if (res.status !== 200) {
      await b.req("/api/auth/register", { method: "POST", body: JSON.stringify(userB) });
      const login = await b.req("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: userB.email, password: userB.password }),
      });
      expect(login.status).toBe(200);
    }
  });

  test("GET /api/auth/me returns session user", async () => {
    const res = await a.req("/api/auth/me");
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(userA.email);
  });
});

describe("projects", () => {
  let projectId = "";

  test("unauthenticated access is blocked", async () => {
    const anon = makeClient();
    const res = await anon.req("/api/projects");
    expect(res.status).toBe(401);
  });

  test("create project", async () => {
    const res = await a.req("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Integration Test House", description: "test" }),
    });
    expect(res.status).toBe(201);
    projectId = res.body.project.id;
    expect(res.body.project.status).toBe("DRAFT");
  });

  test("list projects shows the new project", async () => {
    const res = await a.req("/api/projects");
    expect(res.status).toBe(200);
    expect(res.body.projects.some((p: any) => p.id === projectId)).toBe(true);
  });

  test("project detail returns full state", async () => {
    const res = await a.req(`/api/projects/${projectId}`);
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe("Integration Test House");
    expect(Array.isArray(res.body.regions)).toBe(true);
    expect(Array.isArray(res.body.designs)).toBe(true);
  });

  test("OWNERSHIP ISOLATION: user B cannot read user A's project", async () => {
    const res = await b.req(`/api/projects/${projectId}`);
    expect(res.status).toBe(404);
    const res2 = await b.req(`/api/projects/${projectId}/regions`, { method: "PUT", body: JSON.stringify({ regions: [] }) });
    expect([401, 404]).toContain(res2.status);
  });

  test("image upload validates content server-side (rejects text file disguised as jpg)", async () => {
    const form = new FormData();
    const fake = new Blob([Buffer.from("this is definitely not an image, just plain text bytes")], {
      type: "image/jpeg",
    });
    form.append("file", fake, "house.jpg");
    const res = await a.req(`/api/projects/${projectId}/images`, { method: "POST", body: form });
    expect([400, 422]).toContain(res.status);
    expect(res.body.error.message).toMatch(/photo|image|file/i);
  });

  test("image upload accepts a real photo", async () => {
    const buf = await readFile("storage/seed/sample-house.jpg");
    const form = new FormData();
    form.append("file", new Blob([buf], { type: "image/jpeg" }), "house.jpg");
    const res = await a.req(`/api/projects/${projectId}/images`, { method: "POST", body: form });
    expect(res.status).toBe(201);
    expect(res.body.image.width).toBeGreaterThan(0);
  });

  test("image serving requires ownership", async () => {
    const detail = await a.req(`/api/projects/${projectId}`);
    const imageId = detail.body.images[0].id;
    const own = await a.req(`/api/files/${imageId}`);
    expect(own.status).toBe(200);
    const other = await b.req(`/api/files/${imageId}`);
    expect(other.status).toBe(404);
  });

  test("region bulk save persists polygons", async () => {
    const regions = [
      {
        type: "WALL",
        label: "Test Wall",
        polygon: [
          { x: 0.1, y: 0.1 },
          { x: 0.9, y: 0.1 },
          { x: 0.9, y: 0.9 },
          { x: 0.1, y: 0.9 },
        ],
      },
      {
        type: "DOOR",
        label: "Test Door",
        polygon: [
          { x: 0.4, y: 0.5 },
          { x: 0.6, y: 0.5 },
          { x: 0.6, y: 0.9 },
          { x: 0.4, y: 0.9 },
        ],
      },
    ];
    const res = await a.req(`/api/projects/${projectId}/regions`, {
      method: "PUT",
      body: JSON.stringify({ regions }),
    });
    expect(res.status).toBe(200);
    expect(res.body.regions).toHaveLength(2);
    expect(res.body.regions[0].polygon).toHaveLength(4);

    const invalid = await a.req(`/api/projects/${projectId}/regions`, {
      method: "PUT",
      body: JSON.stringify({
        regions: [{ type: "WALL", label: "bad", polygon: [{ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.5 }, { x: 0.5, y: 0.51 }] }],
      }),
    });
    expect(invalid.status).toBe(422);
  });

  test("delete project (soft) removes it from list", async () => {
    const create = await a.req("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "To Delete" }),
    });
    const id = create.body.project.id;
    const del = await a.req(`/api/projects/${id}`, { method: "DELETE" });
    expect(del.status).toBe(200);
    const list = await a.req("/api/projects");
    expect(list.body.projects.some((p: any) => p.id === id)).toBe(false);
  });
});

describe("material catalog", () => {
  test("catalog returns seeded materials across 7 categories", async () => {
    const res = await a.req("/api/materials");
    expect(res.status).toBe(200);
    const cats = new Set(res.body.materials.map((m: any) => m.category));
    for (const c of ["PAINT", "STONE_CLADDING", "TILES", "TEXTURE", "GLASS_RAILING", "METAL_RAILING", "PANELS"]) {
      expect(cats.has(c)).toBe(true);
    }
    // structured data present
    const paint = res.body.materials.find((m: any) => m.category === "PAINT");
    expect(paint.coverage).toBeGreaterThan(0);
    expect(paint.materialRate).toBeGreaterThan(0);
    expect(paint.colorOptions.length).toBeGreaterThan(0);
    expect(paint.advantages.length).toBeGreaterThan(0);
  });
});

describe("demo project end-to-end (estimate + report)", () => {
  test("demo login works", async () => {
    const res = await demo.req("/api/auth/demo", { method: "POST" });
    expect(res.status).toBe(200);
    expect(res.body.user.isDemo).toBe(true);
  });

  test("demo project has regions, designs, estimate", async () => {
    const list = await demo.req("/api/projects");
    const demoProject = list.body.projects.find((p: any) => p.name === "Modern Villa Renovation");
    expect(demoProject).toBeTruthy();
    const detail = await demo.req(`/api/projects/${demoProject.id}`);
    expect(detail.body.regions.length).toBeGreaterThan(3);
    expect(detail.body.designs.length).toBeGreaterThan(0);
    const design = detail.body.designs[0];
    expect(design.assignments.length).toBeGreaterThan(0);
    expect(design.estimate).toBeTruthy();
    expect(design.estimate.grandTotal).toBeGreaterThan(0);
    // generated image exists
    expect(design.generatedImage).toBeTruthy();
  });

  test("estimate recalculation is deterministic (idempotent math)", async () => {
    const list = await demo.req("/api/projects");
    const demoProject = list.body.projects.find((p: any) => p.name === "Modern Villa Renovation");
    const detail = await demo.req(`/api/projects/${demoProject.id}`);
    const design = detail.body.designs[0];
    const before = design.estimate.grandTotal;
    const res = await demo.req(`/api/designs/${design.id}/calculate`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(res.body.estimate.grandTotal).toBeCloseTo(before, 1);
    // items include wastage math
    const item = res.body.estimate.items[0];
    expect(item.wastagePercent).toBeGreaterThanOrEqual(0);
    expect(item.finalQuantity).toBeGreaterThanOrEqual(item.baseQuantity);
  });

  test("PDF report generates and downloads", async () => {
    const list = await demo.req("/api/projects");
    const demoProject = list.body.projects.find((p: any) => p.name === "Modern Villa Renovation");
    const detail = await demo.req(`/api/projects/${demoProject.id}`);
    const design = detail.body.designs[0];
    const res = await demo.req(`/api/designs/${design.id}/report`, { method: "POST" });
    expect(res.status).toBe(201);
    expect(res.body.report.fileName).toMatch(/\.pdf$/);

    const dl = await demo.req(res.body.report.downloadUrl);
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toBe("application/pdf");
    const bytes = new Uint8Array(dl.body as ArrayBuffer);
    // %PDF magic
    expect(bytes[0]).toBe(0x25); // %
    expect(bytes[1]).toBe(0x50); // P
    expect(bytes[2]).toBe(0x44); // D
    expect(bytes[3]).toBe(0x46); // F
    expect(bytes.length).toBeGreaterThan(20000); // substantial document with images
  });

  test("report requires estimate (validation)", async () => {
    // create a fresh project with no estimate -> report must fail cleanly
    const create = await demo.req("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Empty Report Test" }),
    });
    const pid = create.body.project.id;
    const designs = await demo.req(`/api/projects/${pid}/designs`, {
      method: "POST",
      body: JSON.stringify({ name: "Design X" }),
    });
    const res = await demo.req(`/api/designs/${designs.body.design.id}/report`, { method: "POST" });
    expect([400, 422]).toContain(res.status);
    // cleanup
    await demo.req(`/api/projects/${pid}`, { method: "DELETE" });
  });
});
