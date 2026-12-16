/**
 * Deterministic 21x21 QR-like validation matrix generator with standard
 * 7x7 corner finder patterns and timing patterns. Zero external dependencies,
 * safe for both React SVG Live Preview and PDFKit vector rendering.
 */
export function buildDocumentQrMatrix(payload: string, size = 21): boolean[][] {
  const n = Math.max(21, size);
  const matrix: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = row0 + r;
        const cc = col0 + c;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          matrix[rr][cc] = false;
        } else {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[rr][cc] = isBorder || isCenter;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i += 1) {
    reserved[6][i] = true;
    matrix[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    matrix[i][6] = i % 2 === 0;
  }

  // Alignment anchor near bottom-right
  const ar = n - 7;
  const ac = n - 7;
  for (let r = -1; r <= 3; r += 1) {
    for (let c = -1; c <= 3; c += 1) {
      const rr = ar + r;
      const cc = ac + c;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n && !reserved[rr][cc]) {
        reserved[rr][cc] = true;
        const isEdge = r === -1 || r === 3 || c === -1 || c === 3;
        const isMid = r === 1 && c === 1;
        matrix[rr][cc] = isEdge || isMid;
      }
    }
  }

  // Deterministic FNV-1a seeded PRNG over payload
  let seed = 2166136261;
  const text = payload || 'ERP-DOC';
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (reserved[r][c]) continue;
      seed ^= (r * 31 + c * 17 + 0x9e3779b9) >>> 0;
      seed = Math.imul(seed, 16777619) >>> 0;
      matrix[r][c] = ((seed >>> 16) & 1) === 1;
    }
  }

  return matrix;
}
