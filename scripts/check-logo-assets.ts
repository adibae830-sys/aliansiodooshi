/**
 * Simple logo asset check script:
 * Warns when any logo file exceeds 2 MB or has an extreme aspect ratio (> 5:1 or < 1:5).
 *
 * Run: npx tsx scripts/check-logo-assets.ts [optional-paths...]
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 2 * 1024 * 1024;
const EXTREME_RATIO = 5;

function readPngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  const sig = buf.subarray(0, 8);
  if (
    sig[0] !== 0x89 ||
    sig[1] !== 0x50 ||
    sig[2] !== 0x4e ||
    sig[3] !== 0x47
  ) {
    return null;
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function readJpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (
      marker === 0xc0 ||
      marker === 0xc1 ||
      marker === 0xc2
    ) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return null;
}

function getImageDimensions(buf: Buffer): { width: number; height: number } | null {
  return readPngSize(buf) || readJpegSize(buf);
}

const defaultTargets = [
  'public/favicon-512.png',
  'public/favicon-192.png',
  'public/apple-touch-icon.png',
  'public/favicon-32.png',
  'public/favicon-16.png',
  'public/assets/aistudio/Logo_SHI_png_2ef5be9e.png',
];

const targets = process.argv.slice(2).length > 0 ? process.argv.slice(2) : defaultTargets;
let warningCount = 0;

for (const rel of targets) {
  const full = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(full)) continue;
  const stat = fs.statSync(full);
  const buf = fs.readFileSync(full);
  const dims = getImageDimensions(buf);
  const sizeKb = Math.round(stat.size / 1024);
  const issues: string[] = [];

  if (stat.size > MAX_BYTES) {
    issues.push(`ukuran file ${sizeKb} KB melebihi 2 MB`);
  }
  if (dims) {
    const ratio = dims.width / Math.max(1, dims.height);
    if (ratio > EXTREME_RATIO || ratio < 1 / EXTREME_RATIO) {
      issues.push(`rasio ekstrem ${dims.width}x${dims.height} (${ratio.toFixed(2)}:1)`);
    }
  }

  if (issues.length > 0) {
    warningCount += 1;
    console.warn(`WARN ${rel}: ${issues.join(', ')}`);
  } else {
    console.log(
      `OK   ${rel} (${dims ? `${dims.width}x${dims.height}` : 'unknown dims'}, ${sizeKb} KB)`
    );
  }
}

if (warningCount > 0) {
  console.warn(`Selesai dengan ${warningCount} peringatan logo.`);
} else {
  console.log('Semua file logo yang diperiksa aman.');
}
