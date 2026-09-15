import { describe, test, expect } from "../test-helper";
import { redactMetadata } from "@/lib/logger";

describe("P2 Fix 5: Automatic Logger Secret Redaction", () => {
  test("flat secret keys are redacted", () => {
    const original = {
      email: "homeowner@example.com",
      password: "SuperSecretPassword123!",
      token: "sess_abc123xyz",
    };
    const redacted = redactMetadata(original);

    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.token).toBe("[REDACTED]");
    expect(redacted.email).toBe("homeowner@example.com");
    // Ensure original object is not mutated
    expect(original.password).toBe("SuperSecretPassword123!");
  });

  test("nested secret keys in objects are redacted recursively", () => {
    const input = {
      context: {
        settings: {
          apiKey: "AIzaSySecretKey",
          private_key: "-----BEGIN PRIVATE KEY-----",
        },
        user: {
          id: "usr_1",
          sessionToken: "tok_secure",
        },
      },
    };
    const output = redactMetadata(input);

    expect(output.context.settings.apiKey).toBe("[REDACTED]");
    expect(output.context.settings.private_key).toBe("[REDACTED]");
    expect(output.context.user.sessionToken).toBe("[REDACTED]");
    expect(output.context.user.id).toBe("usr_1");
  });

  test("secrets inside arrays of objects are redacted", () => {
    const input = {
      headers: [
        { authorization: "Bearer secret-jwt-token" },
        { cookie: "reno_session=abcdef123456" },
        { "content-type": "application/json" },
      ],
    };
    const output = redactMetadata(input);

    expect(output.headers[0].authorization).toBe("[REDACTED]");
    expect(output.headers[1].cookie).toBe("[REDACTED]");
    expect(output.headers[2]["content-type"]).toBe("application/json");
  });

  test("mixed-case and variant secret keys are redacted", () => {
    const input = {
      PASSWORD: "pass",
      Api_Key: "key1",
      APIKEY: "key2",
      AuThOrIzAtIoN: "auth_val",
      CrEdEnTiAl: "cred_val",
      normalField: "visible",
    };
    const output = redactMetadata(input);

    expect(output.PASSWORD).toBe("[REDACTED]");
    expect(output.Api_Key).toBe("[REDACTED]");
    expect(output.APIKEY).toBe("[REDACTED]");
    expect(output.AuThOrIzAtIoN).toBe("[REDACTED]");
    expect(output.CrEdEnTiAl).toBe("[REDACTED]");
    expect(output.normalField).toBe("visible");
  });

  test("large data:image base64 strings are collapsed to prevent dumping image bytes", () => {
    const rawImage = "data:image/jpeg;base64," + "A".repeat(5000);
    const input = {
      thumbnail: rawImage,
      label: "front-porch",
    };
    const output = redactMetadata(input);

    expect(output.label).toBe("front-porch");
    expect(output.thumbnail.includes("[image data:")).toBe(true);
    expect(output.thumbnail.length < 100).toBe(true);
  });

  test("null, undefined, and non-object primitives are preserved safely", () => {
    expect(redactMetadata(null)).toBe(null);
    expect(redactMetadata(undefined)).toBe(undefined);
    expect(redactMetadata("plain string")).toBe("plain string");
    expect(redactMetadata(42)).toBe(42);
  });
});
