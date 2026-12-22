import fs from 'node:fs';
import path from 'node:path';

/**
 * Zero-dependency TSX scanner for hardcoded Indonesian UI text in src/**\/*.tsx
 * outside t(...) / tm(...). Compatible with any TypeScript version (including TS 7).
 *
 * Usage:
 *   npx tsx scripts/find-hardcoded-text.ts [--write-report] [--json] [--file <substr>] [--show-samples <n>]
 */

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const REPORT_PATH = path.join(ROOT, 'docs', 'i18n-audit.md');

// Explicit allowlist of files that define i18n dictionaries or pure dev demos
const IGNORED_FILES = new Set<string>([
  'src/lib/i18n.tsx',
  'src/components/ui/OrbitLoadingPillDemo.tsx',
]);

// Common Indonesian UI words / phrases (word-boundary matched, case-insensitive)
const ID_PATTERNS: RegExp[] = [
  // Multi-word phrases (high confidence)
  /\btidak ada\b/i,
  /\bbelum ada\b/i,
  /\btidak dapat\b/i,
  /\btidak boleh\b/i,
  /\btidak ditemukan\b/i,
  /\bharus diisi\b/i,
  /\bwajib diisi\b/i,
  /\byang dipilih\b/i,
  /\bdalam proses\b/i,
  /\bsiap kirim\b/i,
  /\bsudah dipick\b/i,
  /\bmenunggu persetujuan\b/i,
  /\blewat jatuh tempo\b/i,
  /\bjatuh tempo\b/i,
  /\bmuat ulang\b/i,
  /\btampilkan semua\b/i,
  /\bbatal pilih\b/i,
  /\bbuat baru\b/i,
  /\bperlu diisi\b/i,
  /\bdi gudang\b/i,
  /\bke gudang\b/i,
  /\bdari gudang\b/i,
  /\bhak akses\b/i,
  /\bnama perusahaan\b/i,
  /\bno\.?\s*dokumen\b/i,
  /\bdokumen sumber\b/i,
  /\bdaftar harga\b/i,
  /\bsatuan ukuran\b/i,
  /\btermin pembayaran\b/i,
  /\bmetode pembayaran\b/i,
  /\bmetode pengiriman\b/i,
  /\bbahan baku\b/i,
  /\bproduk jadi\b/i,
  /\bbarang jadi\b/i,
  /\bgudang utama\b/i,
  /\blokasi tujuan\b/i,
  /\blokasi asal\b/i,
  /\bsurat jalan\b/i,
  /\bfaktur pajak\b/i,
  /\bnota kredit\b/i,
  /\btagihan vendor\b/i,
  /\bpesan whatsapp\b/i,
  /\bkirim email\b/i,
  /\btandai sebagai\b/i,
  /\bmasukkan di\b/i,
  /\bkonfirmasi pesanan\b/i,
  /\bbuat faktur\b/i,
  /\bbuat tagihan\b/i,
  /\bterima produk\b/i,
  /\bhari terakhir\b/i,
  /\bbulan ini\b/i,
  /\bminggu ini\b/i,
  /\btahun ini\b/i,
  /\bhari ini\b/i,
  /\bsemua waktu\b/i,
  /\bkosongkan filter\b/i,
  /\bhapus filter\b/i,
  /\bpilih semua\b/i,
  /\bklik untuk\b/i,
  /\bapakah anda\b/i,
  /\byakin ingin\b/i,
  /\btidak valid\b/i,
  /\bberhasil disimpan\b/i,
  /\bgagal menyimpan\b/i,
  /\bberhasil dihapus\b/i,
  /\bgagal menghapus\b/i,
  /\bgagal memuat\b/i,
  /\bterjadi kesalahan\b/i,
  /\btanda tangan\b/i,
  /\bpenanggung jawab\b/i,

  // Single core Indonesian UI words
  /\bsimpan\b/i,
  /\bmenyimpan\b/i,
  /\btersimpan\b/i,
  /\bbatal\b/i,
  /\bdibatalkan\b/i,
  /\bmembatalkan\b/i,
  /\bhapus\b/i,
  /\bmenghapus\b/i,
  /\bdihapus\b/i,
  /\btambah\b/i,
  /\btambahkan\b/i,
  /\bmenambah\b/i,
  /\bmemuat\b/i,
  /\bmemproses\b/i,
  /\bpilih\b/i,
  /\bdipilih\b/i,
  /\bmemilih\b/i,
  /\bpilihan\b/i,
  /\bkonfirmasi\b/i,
  /\bmengonfirmasi\b/i,
  /\bdikonfirmasi\b/i,
  /\btanggal\b/i,
  /\bgagal\b/i,
  /\bberhasil\b/i,
  /\bubah\b/i,
  /\bperbarui\b/i,
  /\bmemperbarui\b/i,
  /\bcari\b/i,
  /\bpencarian\b/i,
  /\bcetak\b/i,
  /\bmencetak\b/i,
  /\bekspor\b/i,
  /\bmengekspor\b/i,
  /\bimpor\b/i,
  /\bunggah\b/i,
  /\bdiunggah\b/i,
  /\bmengunggah\b/i,
  /\bunduh\b/i,
  /\btutup\b/i,
  /\bbuka\b/i,
  /\bkembali\b/i,
  /\blanjut\b/i,
  /\blanjutkan\b/i,
  /\bsebelumnya\b/i,
  /\bberikutnya\b/i,
  /\bsemua\b/i,
  /\baktif\b/i,
  /\bnonaktif\b/i,
  /\bmenunggu\b/i,
  /\bterlambat\b/i,
  /\bselesai\b/i,
  /\bditerima\b/i,
  /\bdikirim\b/i,
  /\bterkirim\b/i,
  /\bterkunci\b/i,
  /\bkunci\b/i,
  /\bditolak\b/i,
  /\bdisetujui\b/i,
  /\bsetujui\b/i,
  /\btolak\b/i,
  /\blunas\b/i,
  /\bpiutang\b/i,
  /\bhutang\b/i,
  /\butang\b/i,
  /\bpelanggan\b/i,
  /\bpemasok\b/i,
  /\bpembeli\b/i,
  /\bpenjual\b/i,
  /\bpenjualan\b/i,
  /\bpembelian\b/i,
  /\bpengiriman\b/i,
  /\bpenerimaan\b/i,
  /\bpenyesuaian\b/i,
  /\bperusahaan\b/i,
  /\bpengguna\b/i,
  /\bkaryawan\b/i,
  /\bpengaturan\b/i,
  /\bgudang\b/i,
  /\blokasi\b/i,
  /\bstok\b/i,
  /\bbahan\b/i,
  /\bproduk\b/i,
  /\bjumlah\b/i,
  /\bsatuan\b/i,
  /\bharga\b/i,
  /\bbiaya\b/i,
  /\bpajak\b/i,
  /\bdiskon\b/i,
  /\bfaktur\b/i,
  /\btagihan\b/i,
  /\bpembayaran\b/i,
  /\bbayar\b/i,
  /\bjurnal\b/i,
  /\bsaldo\b/i,
  /\bakuntansi\b/i,
  /\bmanufaktur\b/i,
  /\bproduksi\b/i,
  /\bkualitas\b/i,
  /\bkarantina\b/i,
  /\bsortir\b/i,
  /\bretur\b/i,
  /\blaporan\b/i,
  /\bringkasan\b/i,
  /\bcatatan\b/i,
  /\bketerangan\b/i,
  /\bdeskripsi\b/i,
  /\balamat\b/i,
  /\btelepon\b/i,
  /\bkontak\b/i,
  /\bnama\b/i,
  /\bnomor\b/i,
  /\bkode\b/i,
  /\bwaktu\b/i,
  /\bbulan\b/i,
  /\btahun\b/i,
  /\bminggu\b/i,
  /\bperiode\b/i,
  /\baksi\b/i,
  /\btindakan\b/i,
  /\bpengadaan\b/i,
  /\bpenawaran\b/i,
  /\bpermintaan\b/i,
  /\bpesanan\b/i,
  /\bdraf\b/i,
  /\bbaru\b/i,
  /\bsalin\b/i,
  /\bsalinan\b/i,
  /\bgandakan\b/i,
  /\bmenggandakan\b/i,
  /\bkirim\b/i,
  /\bmengirim\b/i,
  /\bterima\b/i,
  /\bvalidasi\b/i,
  /\bmemvalidasi\b/i,
  /\btervalidasi\b/i,
  /\bperingatan\b/i,
  /\bkesalahan\b/i,
  /\binformasi\b/i,
  /\bdaftar\b/i,
  /\bkolom\b/i,
  /\bbaris\b/i,
  /\bhalaman\b/i,
  /\burutkan\b/i,
  /\bkelompokkan\b/i,
  /\bkelola\b/i,
  /\btampilkan\b/i,
  /\bsembunyikan\b/i,
  /\bkosong\b/i,
  /\bwajib\b/i,
  /\bopsional\b/i,
  /\bkurang\b/i,
  /\blebih\b/i,
  /\bsisa\b/i,
  /\brata-rata\b/i,
  /\bpersetujuan\b/i,
  /\bpemeriksaan\b/i,
  /\binspeksi\b/i,
  /\bkeputusan\b/i,
  /\bpembuangan\b/i,
  /\bkedaluwarsa\b/i,
  /\bpenimbangan\b/i,
  /\bpengemasan\b/i,
  /\balasan\b/i,
  /\blampiran\b/i,
  /\baktivitas\b/i,
  /\bpesan\b/i,
  /\briwayat\b/i,
  /\bbagian\b/i,
  /\bperiksa\b/i,
  /\bhanya\b/i,
  /\bbelum\b/i,
  /\bsudah\b/i,
  /\btidak\b/i,
  /\buntuk\b/i,
  /\bdengan\b/i,
  /\btanpa\b/i,
  /\batau\b/i,
  /\byang\b/i,
  /\bmasuk\b/i,
  /\bkeluar\b/i,
  /\bantrean\b/i,
  /\bantrian\b/i,
  /\btersedia\b/i,
  /\btersisa\b/i,
  /\bdiperiksa\b/i,
  /\blolos\b/i,
  /\bbersyarat\b/i,
  /\bsebagian\b/i,
  /\bpenuh\b/i,
  /\bcukup\b/i,
  /\bperlu\b/i,
  /\bharus\b/i,
  /\bboleh\b/i,
  /\bdapat\b/i,
  /\bsegera\b/i,
  /\botomatis\b/i,
  /\blainnya\b/i,
  /\bumum\b/i,
  /\bpribadi\b/i,
  /\bganti\b/i,
  /\bpasang\b/i,
  /\bmulai\b/i,
  /\bhentikan\b/i,
  /\bsesuaikan\b/i,
  /\baktifkan\b/i,
  /\bnonaktifkan\b/i,
  /\bpratinjau\b/i,
  /\btemplat\b/i,
  /\bseluruh\b/i,
];

interface Finding {
  file: string;
  line: number;
  kind: 'jsx_text' | 'string' | 'template';
  text: string;
  matched: string;
}

function walkTsxFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...walkTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out.sort();
}

function looksLikeCodeOrCss(text: string): boolean {
  const t = text.trim();
  if (!t || t.length < 2) return true;
  if (/^(https?:\/\/|\/api\/|mailto:|tel:)/i.test(t)) return true;
  if (/^[a-z0-9_.:/-]+$/i.test(t) && (t.includes('_') || t.includes('-') || t.includes('.'))) {
    return true;
  }
  const tokens = t.split(/\s+/);
  if (tokens.length >= 2) {
    const cssLike = tokens.filter((tok) =>
      /^(dark:|hover:|focus:|sm:|md:|lg:|xl:|disabled:|flex|grid|bg-|text-|border-|rounded|px-|py-|pt-|pb-|pl-|pr-|p-|m-|mt-|mb-|ml-|mr-|gap-|w-|h-|min-|max-|inline|block|hidden|items-|justify-|shrink-|grow-|font-|leading-|tracking-|whitespace-|overflow-|cursor-|transition|opacity-|shadow|z-|top-|left-|right-|bottom-|inset-|absolute|relative|sticky|fixed)/.test(
        tok
      )
    ).length;
    if (cssLike / tokens.length >= 0.5) return true;
  }
  return false;
}

function matchIndonesian(text: string): string | null {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (looksLikeCodeOrCss(cleaned)) return null;
  for (const re of ID_PATTERNS) {
    const m = re.exec(cleaned);
    if (m) return m[0];
  }
  return null;
}

function getLineContext(lineText: string, colStart: number): {
  skip: boolean;
  reason?: string;
} {
  const before = lineText.slice(0, colStart);
  const trimmed = lineText.trim();

  // Skip imports/exports/types/comments
  if (/^(import |export type |\/\/|\*|\/\*)/.test(trimmed)) return { skip: true };
  // Skip console.* lines
  if (/console\.(log|warn|error|info|debug)\(/.test(before)) return { skip: true };
  // Skip explicit t(...) or tm(...) wrapping the literal directly on the same line
  if (/\b(?:t|tm|translate|translateMenuText)\(\s*[^)]*$/.test(before)) {
    // Allow if we already closed a comma beyond fallback? Usually t('key', 'Indonesian fallback') IS i18n-wrapped.
    return { skip: true };
  }
  // Skip non-visible JSX attributes right before the literal
  if (
    /(className|htmlFor|viewBox|data-[a-z-]+|id|key|type|name|value|href|src|autoComplete|inputMode|accept|pattern|role|target|rel|fontFamily)\s*=\s*\{?\s*$/.test(
      before
    )
  ) {
    return { skip: true };
  }
  // Skip comparisons like === 'batal'
  if (/[!=]==?\s*$/.test(before)) return { skip: true };
  // Skip localStorage/sessionStorage/fetch keys
  if (/(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\(\s*$/.test(before)) {
    return { skip: true };
  }
  // Skip inline { id: '...', en: '...' } object entries
  if (/\bid\s*:\s*$/.test(before) && /\ben\s*:/.test(lineText)) {
    return { skip: true };
  }
  // Skip `label: '...', labelEn: '...'` entries
  if (/\blabel\s*:\s*$/.test(before) && /\blabelEn\s*:/.test(lineText)) {
    return { skip: true };
  }
  // Skip explicit `isEn ? 'en' : 'id'` or `language === 'en' ? 'en' : 'id'` ternary fallbacks
  if (/\b(isEn|language\s*===\s*'en')\s*\?/.test(lineText) && /:\s*$/.test(before)) {
    return { skip: true };
  }
  // Skip `sampleFallbackId` dictionary objects that have a matching `sampleFallbackEn`
  if (/\bsampleFallbackId\s*:\s*$/.test(before)) {
    return { skip: true };
  }
  return { skip: false };
}

/**
 * Lightweight line-aware scanner that strips comments, tracks multi-line t(...)/tm(...)
 * call depth roughly, and extracts string literals, template literals, and JSX text nodes.
 */
function scanFile(filePath: string): Finding[] {
  const rel = path.relative(ROOT, filePath).split(path.sep).join('/');
  if (IGNORED_FILES.has(rel)) return [];

  const src = fs.readFileSync(filePath, 'utf8');
  const lines = src.split('\n');
  const findings: Finding[] = [];

  // Track block comment & approximate t(...) multiline paren depth
  let inBlockComment = false;
  let i = 0;
  let line = 1;
  let col = 0;
  let prevChar = '';
  const n = src.length;

  // Stack of `{ kind: 't' | 'other', depth: number }` is approximated by tracking call starts
  const parenIsT: boolean[] = [];

  const pushIfMatch = (kind: Finding['kind'], raw: string, startLine: number, startCol: number) => {
    // If inside any active t(...) or tm(...) call, skip
    if (parenIsT.some(Boolean)) return;

    const lineText = lines[startLine - 1] ?? '';
    const ctx = getLineContext(lineText, startCol);
    if (ctx.skip) return;

    // Ignore JSX tag names / code expressions mistakenly captured between > and <
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    if (kind === 'jsx_text') {
      // Skip JS code fragments that appear between generics or arrow functions like `=>` / `;` / `const `
      if (/[;={}]|\b(const|let|var|return|if|else|import|export|interface|type|async|await)\b/.test(cleaned)) {
        return;
      }
      if (/&&|\|\||===|!==|\?\./.test(cleaned)) return;
    }

    const matched = matchIndonesian(cleaned);
    if (!matched) return;

    // Avoid duplicating exact same line+text
    findings.push({
      file: rel,
      line: startLine,
      kind,
      text: cleaned.length > 90 ? `${cleaned.slice(0, 87)}...` : cleaned,
      matched,
    });
  };

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < n; k++) {
      const ch = src[i];
      prevChar = ch;
      if (ch === '\n') {
        line++;
        col = 0;
      } else {
        col++;
      }
      i++;
    }
  };

  const isIdentBeforeParen = (pos: number): boolean => {
    // Look backwards skipping spaces for `t`, `tm`, `translate`, `translateMenuText`, `console.error`, etc.
    let p = pos - 1;
    while (p >= 0 && /\s/.test(src[p])) p--;
    let end = p + 1;
    while (p >= 0 && /[A-Za-z0-9_$]/.test(src[p])) p--;
    const word = src.slice(p + 1, end);
    if (word === 't' || word === 'tm' || word === 'translate' || word === 'translateMenuText') {
      // Ensure not preceded by a letter (already checked) and check if property access is `.t` or standalone
      const beforeWord = p >= 0 ? src[p] : '';
      if (beforeWord === '.' || !/[A-Za-z0-9_$]/.test(beforeWord)) {
        return true;
      }
    }
    if (
      (word === 'log' || word === 'warn' || word === 'error' || word === 'info') &&
      p >= 7 &&
      src.slice(p - 7, p + 1) === 'console.'
    ) {
      return true;
    }
    return false;
  };

  let inJsxTag = false;
  let lastNonWs = '';

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        advance(2);
        inBlockComment = false;
      } else {
        advance(1);
      }
      continue;
    }

    // Comments
    if (ch === '/' && next === '/') {
      while (i < n && src[i] !== '\n') advance(1);
      continue;
    }
    if (ch === '/' && next === '*') {
      advance(2);
      inBlockComment = true;
      continue;
    }

    // Track parens for t(...) / tm(...)
    if (ch === '(') {
      parenIsT.push(isIdentBeforeParen(i));
      lastNonWs = ch;
      advance(1);
      continue;
    }
    if (ch === ')') {
      if (parenIsT.length > 0) parenIsT.pop();
      lastNonWs = ch;
      advance(1);
      continue;
    }

    // Track JSX text nodes when immediately after `>` outside tags
    if (ch === '>' && prevChar !== '=') {
      inJsxTag = false;
      lastNonWs = ch;
      advance(1);
      // Peek ahead until `<`, `{`, or newline-with-code
      const startLine = line;
      const startCol = col;
      let j = i;
      let text = '';
      while (j < n && src[j] !== '<' && src[j] !== '{' && src[j] !== '}') {
        text += src[j];
        j++;
      }
      const hasAlpha = /[A-Za-zÀ-ÿ]{2,}/.test(text);
      if (hasAlpha && (src[j] === '<' || src[j] === '{')) {
        // Double-check it isn't a TS generic / comparison line ending in `;`
        if (!text.includes(';') && !text.includes('`')) {
          pushIfMatch('jsx_text', text, startLine, startCol);
        }
      }
      continue;
    }

    // Strings: '...' or "..."
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const startLine = line;
      const startCol = col;
      advance(1);
      let str = '';
      while (i < n) {
        const c = src[i];
        if (c === '\\') {
          str += src[i + 1] ?? '';
          advance(2);
          continue;
        }
        if (c === quote) {
          advance(1);
          break;
        }
        if (c === '\n') break;
        str += c;
        advance(1);
      }
      // Skip JSX attribute `...="..."` handled in getLineContext; skip import paths
      pushIfMatch('string', str, startLine, startCol);
      lastNonWs = quote;
      continue;
    }

    // Template literal: `...`
    if (ch === '`') {
      const startLine = line;
      const startCol = col;
      advance(1);
      let raw = '';
      let braceDepth = 0;
      while (i < n) {
        const c = src[i];
        const nx = src[i + 1];
        if (c === '\\') {
          raw += nx ?? '';
          advance(2);
          continue;
        }
        if (braceDepth === 0 && c === '`') {
          advance(1);
          break;
        }
        if (c === '$' && nx === '{') {
          braceDepth++;
          raw += '{expr}';
          advance(2);
          continue;
        }
        if (braceDepth > 0) {
          if (c === '{') braceDepth++;
          else if (c === '}') braceDepth--;
          advance(1);
          continue;
        }
        raw += c;
        advance(1);
      }
      pushIfMatch('template', raw, startLine, startCol);
      lastNonWs = '`';
      continue;
    }

    if (ch === '<' && /[A-Za-z/]/.test(next || '')) {
      inJsxTag = true;
    }
    if (!/\s/.test(ch)) lastNonWs = ch;
    void inJsxTag;
    void lastNonWs;
    advance(1);
  }

  // Deduplicate identical (line, text) findings
  const seen = new Set<string>();
  return findings.filter((f) => {
    const k = `${f.line}|${f.text}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function main() {
  const args = process.argv.slice(2);
  const writeReport = args.includes('--write-report');
  const asJson = args.includes('--json');
  const fileIdx = args.indexOf('--file');
  const fileFilter = fileIdx >= 0 ? args[fileIdx + 1] : undefined;

  let files = walkTsxFiles(SRC_DIR);
  if (fileFilter) {
    files = files.filter((f) => f.includes(fileFilter));
  }

  const allFindings: Finding[] = [];
  const countsByFile = new Map<string, number>();

  for (const f of files) {
    const found = scanFile(f);
    if (found.length > 0) {
      allFindings.push(...found);
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      countsByFile.set(rel, found.length);
    }
  }

  const sortedCounts = Array.from(countsByFile.entries()).sort((a, b) => b[1] - a[1]);

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          totalFilesScanned: files.length,
          filesWithFindings: sortedCounts.length,
          totalFindings: allFindings.length,
          countsByFile: Object.fromEntries(sortedCounts),
          findings: allFindings,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(`Scanned ${files.length} .tsx files under src/`);
  console.log(`Files with hardcoded Indonesian text: ${sortedCounts.length}`);
  console.log(`Total occurrences outside t()/tm(): ${allFindings.length}`);
  console.log('---');
  for (const [file, count] of sortedCounts) {
    console.log(`${String(count).padStart(5)}  ${file}`);
  }

  if (writeReport) {
    const now = new Date().toISOString();
    const lines: string[] = [
      '# Audit i18n — Teks Bahasa Indonesia Hardcode (`src/**/*.tsx`)',
      '',
      `Terakhir diperbarui: \`${now}\``,
      `Perintah cek ulang: \`npx tsx scripts/find-hardcoded-text.ts --write-report\``,
      '',
      '## Ringkasan',
      '',
      `- Total file \`.tsx\` dipindai: **${files.length}**`,
      `- File dengan teks Indonesia di luar \`t()\` / \`tm()\`: **${sortedCounts.length}**`,
      `- Total temuan: **${allFindings.length}**`,
      '',
      '## Jumlah Temuan per File',
      '',
      '| File | Jumlah | Status Tahap |',
      '|---|---:|---|',
    ];

    const stageOf = (file: string): string => {
      if (
        file === 'src/App.tsx' ||
        file.includes('OdooSearchBar') ||
        file.includes('OdooListToolbar') ||
        file.includes('OdooSelectionBar') ||
        file.includes('OdooExportDialog') ||
        file.includes('OdooAppSwitcher') ||
        file.includes('PersonalSettingsPanel') ||
        file.includes('OdooSettingsView') ||
        file.includes('DocumentPrintTemplatesPanel') ||
        file.includes('DocumentPdfActionGroup') ||
        file.includes('OdooExecutiveDashboard') ||
        file.includes('ErpModals') ||
        file.includes('ShiLoginScreen') ||
        file.includes('ShiPendingApprovalScreen') ||
        file.includes('src/components/ui/')
      ) {
        return 'Tahap 1 (Umum)';
      }
      if (file.includes('Sales') || file.includes('TradingMaklonPoQueue')) return 'Tahap 2 (Sales)';
      if (file.includes('Purchase')) return 'Tahap 3 (Purchase)';
      if (file.includes('Manufacturing') || file.includes('ProductBom') || file.includes('BomModule'))
        return 'Tahap 4 (Manufacturing)';
      if (
        file.includes('Inventory') ||
        file.includes('Quality') ||
        file.includes('ShopFloor') ||
        file.includes('Quarantine') ||
        file.includes('ComponentPicking') ||
        file.includes('Step6Delivery') ||
        file.includes('ProductForecast') ||
        file.includes('ProductMoves') ||
        file.includes('ProductFormSheet')
      ) {
        return 'Tahap 5 (Inventory/QC/SF)';
      }
      if (
        file.includes('Accounting') ||
        file.includes('ChartOfAccounts') ||
        file.includes('Contacts') ||
        file.includes('UserAccessManagement') ||
        file.includes('Partners')
      ) {
        return 'Tahap 6 (Accounting/Contacts/Users)';
      }
      return 'Legacy (tidak diimpor App.tsx)';
    };

    for (const [file, count] of sortedCounts) {
      lines.push(`| \`${file}\` | ${count} | ${stageOf(file)} |`);
    }

    lines.push(
      '',
      '## Daftar Pengecualian',
      '',
      '- `src/lib/i18n.tsx`: kamus sumber `ERP_I18N` & `MENU_LABEL_EN`.',
      '- `src/components/ui/OrbitLoadingPillDemo.tsx`: demo internal (bukan bagian runtime ERP).',
      '- Data pengguna (nama produk, vendor, pelanggan, nomor dokumen, catatan, nama perusahaan, nama lot) dan nama merek (`PT Sumber Herbal Indonesia`, `TRD`, `SHI`, `CPOBAB`, `BPOM`, `Odoo`, dsb.).',
      '',
      '## Sampel Temuan (maks. 5 per file)',
      ''
    );

    for (const [file] of sortedCounts) {
      const samples = allFindings.filter((x) => x.file === file).slice(0, 5);
      lines.push(`### \`${file}\``);
      for (const s of samples) {
        const escaped = s.text.replace(/`/g, "'");
        lines.push(`- L${s.line} (\`${s.matched}\`): \`${escaped}\``);
      }
      lines.push('');
    }

    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');
    console.log(`\nReport written to ${path.relative(ROOT, REPORT_PATH)}`);
  }
}

main();
