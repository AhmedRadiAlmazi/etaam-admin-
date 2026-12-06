import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeGeohash, isValidCoordinates } from "../src/lib/utils/geohash.ts";

describe("Admin Geohash Utilities", () => {
  it("encodes 9-character deterministic geohash", () => {
    const hash = encodeGeohash(24.7136, 46.6753, 9);
    assert.equal(hash.length, 9);
    assert.equal(hash, encodeGeohash(24.7136, 46.6753, 9));
  });

  it("validates coordinates range strictly", () => {
    assert.equal(isValidCoordinates(24.7136, 46.6753), true);
    assert.equal(isValidCoordinates(95, 46.6753), false);
    assert.equal(isValidCoordinates(24.7136, 200), false);
    assert.equal(isValidCoordinates(Number.NaN, 10), false);
  });
});
