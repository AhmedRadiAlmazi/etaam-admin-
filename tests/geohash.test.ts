import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeGeohash, isValidCoordinates } from "../src/lib/utils/geohash.ts";

describe("Admin Geohash Utilities", () => {
  it("encodes 9-character deterministic geohash", () => {
    const hash = encodeGeohash(15.3694, 44.1910, 9);
    assert.equal(hash.length, 9);
    assert.equal(hash, encodeGeohash(15.3694, 44.1910, 9));
  });

  it("validates coordinates range strictly", () => {
    assert.equal(isValidCoordinates(15.3694, 44.1910), true);
    assert.equal(isValidCoordinates(95, 44.1910), false);
    assert.equal(isValidCoordinates(15.3694, 200), false);
    assert.equal(isValidCoordinates(Number.NaN, 10), false);
  });
});
