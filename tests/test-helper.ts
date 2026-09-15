import { describe, it } from "node:test";
import assert from "node:assert/strict";

export { describe, it as test };

export function expect(actual: any) {
  return {
    toBe(expected: any) {
      assert.strictEqual(actual, expected);
    },
    toEqual(expected: any) {
      assert.deepStrictEqual(actual, expected);
    },
    toBeCloseTo(expected: number, precision = 2) {
      const diff = Math.abs(actual - expected);
      const tolerance = Math.pow(10, -precision) / 2;
      assert.ok(
        diff <= tolerance || Math.abs(diff - tolerance) < 1e-9,
        `Expected ${actual} to be close to ${expected} (diff: ${diff}, tolerance: ${tolerance})`
      );
    },
    toContain(item: any) {
      if (Array.isArray(actual) || typeof actual === "string") {
        assert.ok(actual.includes(item), `Expected ${JSON.stringify(actual)} to contain ${JSON.stringify(item)}`);
      } else if (actual instanceof Set) {
        assert.ok(actual.has(item), `Expected Set to contain ${JSON.stringify(item)}`);
      } else {
        assert.ok(item in actual, `Expected object to contain key ${item}`);
      }
    },
    toBeTruthy() {
      assert.ok(actual, `Expected truthy value, got ${actual}`);
    },
    toBeFalsy() {
      assert.ok(!actual, `Expected falsy value, got ${actual}`);
    },
    toBeGreaterThan(expected: number) {
      assert.ok(actual > expected, `Expected ${actual} > ${expected}`);
    },
    toBeGreaterThanOrEqual(expected: number) {
      assert.ok(actual >= expected, `Expected ${actual} >= ${expected}`);
    },
    toBeLessThan(expected: number) {
      assert.ok(actual < expected, `Expected ${actual} < ${expected}`);
    },
    toBeLessThanOrEqual(expected: number) {
      assert.ok(actual <= expected, `Expected ${actual} <= ${expected}`);
    },
    toMatch(re: RegExp) {
      assert.match(String(actual), re);
    },
    toHaveLength(len: number) {
      assert.strictEqual(actual?.length, len);
    },
    toThrow(errorClass?: any) {
      assert.throws(actual, errorClass);
    },
  };
}
