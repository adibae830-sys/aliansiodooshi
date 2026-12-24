import fs from 'node:fs';
import path from 'node:path';
import { ERROR_CODES } from '../src/server/errors';

/**
 * Checks that:
 * 1. Every static t('key') / t("key") call in src/**\/*.tsx (and src/**\/*.ts)
 *    exists in ERP_I18N inside src/lib/i18n.tsx.
 * 2. Every server error code exported in ERROR_CODES (src/server/errors.ts)
 *    exists as an `err.*` key in ERP_I18N inside src/lib/i18n.tsx.
 * Exits with code 1 if any key is missing.
 *
 * Usage:
 *   npx tsx scripts/check-i18n-keys.ts
 */

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const I18N_FILE = path.join(SRC_DIR, 'lib', 'i18n.tsx');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      walk(full, out);
    } else if (entry.isFile() && /\.(tsx|ts)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function extractDefinedKeys(i18nSource: string): Set<string> {
  const keys = new Set<string>();
  const startIdx = i18nSource.indexOf('export const ERP_I18N');
  const dictStart = startIdx >= 0 ? startIdx : 0;
  // End before MENU_LABEL_EN (or end of file)
  const endMarker = i18nSource.indexOf('const MENU_LABEL_EN', dictStart);
  const section = endMarker > dictStart ? i18nSource.slice(dictStart, endMarker) : i18nSource.slice(dictStart);

  // Match dictionary entries: 'some.key': { id: ..., en: ... } or "some.key": { ... }
  const entryRe = /^\s*(['"])([a-zA-Z0-9_.-]+)\1\s*:\s*\{/gm;
  let m: RegExpExecArray | null;
  while ((m = entryRe.exec(section)) !== null) {
    keys.add(m[2]);
  }
  return keys;
}

function stripCommentsAndStringsForTCheck(source: string): string {
  // Replace block and line comments with equal-length whitespace/newlines to preserve line numbers
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, (m, prefix: string) => prefix + ' '.repeat(m.length - prefix.length));
}

function findMissingKeys(files: string[], definedKeys: Set<string>) {
  const missing: Array<{ file: string; line: number; key: string }> = [];
  // Match t('key') or t("key") ensuring t is a standalone identifier (not .t(, split(, format(, etc.)
  const callRe = /(^|[^\w.$])t\(\s*(['"])([a-zA-Z0-9_.-]+)\2\s*(?:,|\))/g;

  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (rel === 'src/lib/i18n.tsx') continue;

    const raw = fs.readFileSync(file, 'utf8');
    const cleaned = stripCommentsAndStringsForTCheck(raw);
    const lines = cleaned.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      callRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = callRe.exec(line)) !== null) {
        const key = m[3];
        if (!definedKeys.has(key)) {
          missing.push({ file: rel, line: i + 1, key });
        }
      }
    }
  }

  return missing;
}

function findMissingErrorCodes(definedKeys: Set<string>): string[] {
  const missing: string[] = [];
  for (const code of ERROR_CODES) {
    if (!definedKeys.has(code)) {
      missing.push(code);
    }
  }
  return missing;
}

function main() {
  if (!fs.existsSync(I18N_FILE)) {
    console.error(`i18n file not found: ${I18N_FILE}`);
    process.exit(1);
  }

  const i18nSource = fs.readFileSync(I18N_FILE, 'utf8');
  const definedKeys = extractDefinedKeys(i18nSource);
  const files = walk(SRC_DIR);
  const tsxCount = files.filter((f) => f.endsWith('.tsx')).length;
  const missing = findMissingKeys(files, definedKeys);
  const missingErrorCodes = findMissingErrorCodes(definedKeys);

  console.log(
    `Checked ${files.length} source files (${tsxCount} .tsx) and ${ERROR_CODES.length} server ERROR_CODES against ${definedKeys.size} ERP_I18N keys.`
  );

  let hasError = false;

  if (missing.length > 0) {
    hasError = true;
    const uniqueKeys = new Set(missing.map((x) => x.key));
    console.error(`\nFound ${missing.length} missing t() call(s) (${uniqueKeys.size} unique key(s)):`);
    for (const item of missing) {
      console.error(`  - ${item.file}:${item.line} -> ${item.key}`);
    }
  }

  if (missingErrorCodes.length > 0) {
    hasError = true;
    console.error(`\nFound ${missingErrorCodes.length} missing server ERROR_CODE(s) in ERP_I18N:`);
    for (const code of missingErrorCodes) {
      console.error(`  - src/server/errors.ts -> ${code}`);
    }
  }

  if (hasError) {
    process.exit(1);
  }

  console.log('OK: All t() keys and server ERROR_CODES exist in ERP_I18N.');
}

main();
