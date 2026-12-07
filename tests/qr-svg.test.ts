import assert from "node:assert/strict";
import test from "node:test";
import { generateQrMatrix, generateQrSvg } from "../src/lib/utils/qr-svg.ts";

test("QR SVG generator produces valid scannable matrix and SVG", () => {
  const payload = "https://etaam.org/bin/bin_riyadh_olaya_01";
  const matrix = generateQrMatrix(payload);
  assert.ok(matrix.length >= 25 && matrix.length <= 41);
  assert.equal(matrix.length, matrix[0].length);
  // Top-left finder pattern corner must be dark
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[3][3], true);

  const svg = generateQrSvg(payload, { size: 240 });
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes('width="240"'));
  assert.ok(svg.includes("<path d="));
});
