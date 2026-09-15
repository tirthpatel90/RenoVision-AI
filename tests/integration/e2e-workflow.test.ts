import { describe, test, expect } from "../test-helper";
import sharp from "sharp";

const BASE = "http://localhost:3000";

describe("P2 End-to-End API Integration & Workflow Smoke Test", () => {
  let cookie = "";
  let projectId = "";
  let imageId = "";
  let designId = "";
  let jobId = "";
  let reportId = "";
  let testEmail = `p2test_${Date.now()}@example.com`;

  test("1. User registration enforces valid email & 8+ character password", async () => {
    // Attempt invalid password (< 8 chars)
    const badPwRes = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Tester", email: testEmail, password: "short" }),
    });
    expect(badPwRes.status).toBe(422);

    // Valid registration
    const res = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "P2 Tester", email: testEmail, password: "Password123!" }),
    });
    expect(res.status).toBe(200);
    const setCookieHeader = res.headers.get("set-cookie") || "";
    cookie = setCookieHeader.split(";")[0];
    expect(cookie.includes("reno_session=")).toBe(true);
  });

  test("2. Create project", async () => {
    const res = await fetch(`${BASE}/api/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ name: "Suburban Villa P2", description: "Exterior remodel" }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    projectId = data.project.id;
    expect(projectId).toBeTruthy();
  });

  test("3. Upload house photo with magic bytes & dimensions", async () => {
    // Generate valid 1200x800 JPEG image buffer
    const imgBuf = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 180, g: 190, b: 205 } },
    })
      .jpeg()
      .toBuffer();

    const form = new FormData();
    form.append("file", new File([imgBuf], "house-facade.jpg", { type: "image/jpeg" }));

    const headers = new Headers();
    headers.set("Cookie", cookie);

    const res = await fetch(`${BASE}/api/projects/${projectId}/images`, {
      method: "POST",
      headers,
      body: form,
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    imageId = data.image.id;
    expect(imageId).toBeTruthy();
  });

  test("4. Analyze image quality", async () => {
    const res = await fetch(`${BASE}/api/projects/${projectId}/analyze`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(typeof data.analysis.usable).toBe("boolean");
    expect(Array.isArray(data.analysis.qualityReport.checks)).toBe(true);
    expect(data.analysis.qualityReport.checks.length).toBeGreaterThan(0);
  });

  test("5. Detect facade regions & save polygon", async () => {
    const detectRes = await fetch(`${BASE}/api/projects/${projectId}/detect`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(detectRes.status).toBe(200);
    const detectData = await detectRes.json();
    expect(detectData.regions.length).toBeGreaterThan(0);

    const region = detectData.regions[0];

    // Bulk save region editor
    const saveRes = await fetch(`${BASE}/api/projects/${projectId}/regions`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        regions: [
          {
            id: region.id,
            type: "WALL",
            label: "Main Facade Wall",
            polygon: [
              { x: 0.1, y: 0.2 },
              { x: 0.9, y: 0.2 },
              { x: 0.9, y: 0.8 },
              { x: 0.1, y: 0.8 },
            ],
            confidence: 0.9,
            accepted: true,
          },
        ],
      }),
    });
    expect(saveRes.status).toBe(200);
  });

  test("6. Materials catalog and design assignment", async () => {
    const matRes = await fetch(`${BASE}/api/materials`, {
      headers: { Cookie: cookie },
    });
    expect(matRes.status).toBe(200);
    const matData = await matRes.json();
    expect(matData.materials.length).toBeGreaterThan(0);
    const selectedMat = matData.materials[0];

    // Create design
    const desRes = await fetch(`${BASE}/api/projects/${projectId}/designs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ name: "Contemporary Stone & Paint" }),
    });
    expect(desRes.status).toBe(201);
    const desData = await desRes.json();
    designId = desData.design.id;

    // Get current region id
    const regRes = await fetch(`${BASE}/api/projects/${projectId}/regions`, {
      headers: { Cookie: cookie },
    });
    const regData = await regRes.json();
    const activeRegion = regData.regions[0];

    // Assign material
    const assignRes = await fetch(`${BASE}/api/designs/${designId}/assignments`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        assignments: [
          {
            regionId: activeRegion.id,
            materialId: selectedMat.id,
          },
        ],
      }),
    });
    expect(assignRes.status).toBe(200);
  });

  test("7. Generate deterministic visualization and poll job", async () => {
    const genRes = await fetch(`${BASE}/api/designs/${designId}/generate`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(genRes.status).toBe(202);
    const genData = await genRes.json();
    jobId = genData.jobId;
    expect(jobId).toBeTruthy();

    // Poll until completed
    let terminal = false;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const pollRes = await fetch(`${BASE}/api/jobs/${jobId}`, {
        headers: { Cookie: cookie },
      });
      const pollData = await pollRes.json();
      if (pollData.job.status === "COMPLETED" || pollData.job.status === "FAILED") {
        expect(pollData.job.status).toBe("COMPLETED");
        terminal = true;
        break;
      }
    }
    expect(terminal).toBe(true);
  });

  test("8. Calculate estimate and generate PDF report", async () => {
    const calcRes = await fetch(`${BASE}/api/designs/${designId}/calculate`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(calcRes.status).toBe(200);
    const calcData = await calcRes.json();
    expect(calcData.estimate.grandTotal).toBeGreaterThan(0);

    const repRes = await fetch(`${BASE}/api/designs/${designId}/report`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(repRes.status).toBe(201);
    const repData = await repRes.json();
    reportId = repData.report.id;
    expect(reportId).toBeTruthy();

    // Download PDF report
    const dlRes = await fetch(`${BASE}/api/reports/${reportId}`, {
      headers: { Cookie: cookie },
    });
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBuf = await dlRes.arrayBuffer();
    expect(pdfBuf.byteLength).toBeGreaterThan(1000);
  });

  test("9. Re-upload second image: cleanly invalidates active state and starts fresh", async () => {
    const newImgBuf = await sharp({
      create: { width: 1400, height: 900, channels: 3, background: { r: 210, g: 180, b: 160 } },
    })
      .jpeg()
      .toBuffer();

    const form = new FormData();
    form.append("file", new File([newImgBuf], "house-facade-new.jpg", { type: "image/jpeg" }));

    const headers = new Headers();
    headers.set("Cookie", cookie);

    const uploadRes = await fetch(`${BASE}/api/projects/${projectId}/images`, {
      method: "POST",
      headers,
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const uploadData = await uploadRes.json();
    const newImageId = uploadData.image.id;
    expect(newImageId).toBeTruthy();
    expect(newImageId === imageId).toBe(false);

    // Fetch project detail: verify clean slate for new image
    const projRes = await fetch(`${BASE}/api/projects/${projectId}`, {
      headers: { Cookie: cookie },
    });
    const projData = await projRes.json();

    // Active regions must be empty for new image
    expect(projData.regions.length).toBe(0);
    // Active analysis must be null
    expect(projData.analysis).toBe(null);
    // Active designs must be empty (previous design was archived)
    expect(projData.designs.length).toBe(0);

    // Attempting to generate on archived design fails with controlled 400 error
    const genOldRes = await fetch(`${BASE}/api/designs/${designId}/generate`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(genOldRes.status).toBe(400);

    // Attempting to generate report on archived design fails with controlled 400 error
    const repOldRes = await fetch(`${BASE}/api/designs/${designId}/report`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(repOldRes.status).toBe(400);

    // Existing historical report remains downloadable!
    const histRes = await fetch(`${BASE}/api/reports/${reportId}`, {
      headers: { Cookie: cookie },
    });
    expect(histRes.status).toBe(200);
    expect(histRes.headers.get("content-type")).toBe("application/pdf");
  });
});
