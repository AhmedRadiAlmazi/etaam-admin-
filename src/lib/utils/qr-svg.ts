/**
 * Zero-dependency ISO/IEC 18004 QR Code generator (Byte mode, ECC Level M, Versions 1..6).
 * Generates crisp, standard-compliant scannable SVG QR codes completely offline.
 */

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = rsGeneratorPoly(eccLen);
  const rem = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < eccLen - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[eccLen - 1] = gfMul(gen[eccLen], factor);
  }
  return rem;
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  eccPerBlock: number;
  blocks: number;
  alignment: number[];
}

// ISO/IEC 18004 Level M specs for Versions 1..6 (up to 106 bytes)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, eccPerBlock: 10, blocks: 1, alignment: [] },
  { version: 2, size: 25, dataCodewords: 28, eccPerBlock: 16, blocks: 1, alignment: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, eccPerBlock: 26, blocks: 1, alignment: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, eccPerBlock: 18, blocks: 2, alignment: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, eccPerBlock: 24, blocks: 2, alignment: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, eccPerBlock: 16, blocks: 4, alignment: [6, 34] },
];

// Precomputed 15-bit format strings for ECC Level M (00) + mask 0..7 with BCH(15,5) + 0x5412 XOR
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

function encodeData(text: string): { spec: VersionSpec; codewords: Uint8Array } {
  const bytes = new TextEncoder().encode(text);
  // Byte mode overhead: 4 bits mode + 8 bits length = 12 bits -> need ceil((bytes.length*8 + 12)/8) = bytes.length + 2
  const spec = VERSION_SPECS.find((v) => bytes.length + 2 <= v.dataCodewords);
  if (!spec) {
    throw new Error("QR payload exceeds Version 6 capacity");
  }

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data[byteIdx++] = v;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.dataCodewords) {
    data[byteIdx++] = padBytes[padIdx % 2];
    padIdx++;
  }

  // Split into blocks & compute Reed-Solomon ECC
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    eccBlocks.push(rsComputeEcc(slice, spec.eccPerBlock));
  }

  // Interleave data codewords then ECC codewords
  const out = new Uint8Array(spec.dataCodewords + spec.blocks * spec.eccPerBlock);
  let idx = 0;
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) out[idx++] = dataBlocks[b][i];
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) out[idx++] = eccBlocks[b][i];
  }

  return { spec, codewords: out };
}

export function generateQrMatrix(text: string): boolean[][] {
  const { spec, codewords } = encodeData(text);
  const n = spec.size;
  const modules: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const isFunc: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inPattern = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(r, c, inPattern && (inBorder || inCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const align = spec.alignment;
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const r = align[i];
      const c = align[j];
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = n - 8; i < n; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  setFunc(n - 8, 8, true);

  // Place data bits (right-to-left 2-column zig-zag)
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < n; vert++) {
      const r = upward ? n - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[r][c] = dark;
      }
    }
  }

  // Apply Mask 0: (r + c) % 2 == 0
  const maskId = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!isFunc[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  // Write 15-bit format string for Level M + Mask 0
  const fmt = FORMAT_BITS_M[maskId];
  for (let i = 0; i <= 5; i++) modules[8][i] = ((fmt >> (14 - i)) & 1) === 1;
  modules[8][7] = ((fmt >> 8) & 1) === 1;
  modules[8][8] = ((fmt >> 7) & 1) === 1;
  modules[7][8] = ((fmt >> 6) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fmt >> (14 - i)) & 1) === 1;

  for (let i = 0; i < 8; i++) modules[8][n - 1 - i] = ((fmt >> i) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[n - 15 + i][8] = ((fmt >> i) & 1) === 1;

  return modules;
}

export function generateQrSvg(
  text: string,
  options?: { size?: number; fg?: string; bg?: string; quietZone?: number }
): string {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = options?.quietZone ?? 4;
  const viewSize = n + quiet * 2;
  const pxSize = options?.size ?? 220;
  const fg = options?.fg ?? "#0F172A";
  const bg = options?.bg ?? "#FFFFFF";

  const rects: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${pxSize}" height="${pxSize}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${bg}"/><path d="${rects.join("")}" fill="${fg}"/></svg>`;
}
