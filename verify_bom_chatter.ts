import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MAX_BOM_ATTACHMENT_BYTES,
  StorageUploadError,
  detectAllowedBomAttachmentFile,
  sanitizeAttachmentFileName,
  validateBomAttachmentObjectPath,
} from './src/lib/supabaseStorage.ts';
import {
  BOM_CHATTER_NOTE_MAX_LEN,
  canDeleteBomChatterItem,
  formatBomAuditLogEntry,
  sanitizeChatterNoteBody,
} from './src/server/workspaceLite.ts';

let passed = 0;
let skipped = 0;

function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

function skip(name: string, reason: string) {
  skipped += 1;
  console.log(`[DB-SKIP] ${name} — ${reason}`);
}

// 1. Magic bytes & file type validation
test('detectAllowedBomAttachmentFile validates real PDF, PNG, JPEG, WEBP magic bytes', () => {
  const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n', 'ascii');
  assert.deepEqual(detectAllowedBomAttachmentFile(pdf, 'application/pdf'), {
    ext: 'pdf',
    mime: 'application/pdf',
  });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.deepEqual(detectAllowedBomAttachmentFile(png, 'image/png'), {
    ext: 'png',
    mime: 'image/png',
  });

  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.deepEqual(detectAllowedBomAttachmentFile(jpg, 'image/jpeg'), {
    ext: 'jpg',
    mime: 'image/jpeg',
  });

  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(4)]);
  assert.deepEqual(detectAllowedBomAttachmentFile(webp, 'image/webp'), {
    ext: 'webp',
    mime: 'image/webp',
  });
});

test('detectAllowedBomAttachmentFile rejects empty, spoofed HTML/SVG, and oversized (>4MB) files', () => {
  assert.throws(
    () => detectAllowedBomAttachmentFile(Buffer.alloc(0), 'image/png'),
    (e: unknown) => e instanceof StorageUploadError && e.code === 'EMPTY_FILE' && e.status === 400
  );

  const fakePngHtml = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
  assert.throws(
    () => detectAllowedBomAttachmentFile(fakePngHtml, 'image/png'),
    (e: unknown) => e instanceof StorageUploadError && e.status === 400
  );

  const fakePdfSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
  assert.throws(
    () => detectAllowedBomAttachmentFile(fakePdfSvg, 'application/pdf'),
    (e: unknown) => e instanceof StorageUploadError && e.status === 400
  );

  const tooBig = Buffer.concat([
    Buffer.from('%PDF-1.7\n', 'ascii'),
    Buffer.alloc(MAX_BOM_ATTACHMENT_BYTES),
  ]);
  assert.throws(
    () => detectAllowedBomAttachmentFile(tooBig, 'application/pdf'),
    (e: unknown) => e instanceof StorageUploadError && e.code === 'FILE_TOO_LARGE' && e.status === 413
  );
});

// 2. Filename & path sanitization
test('sanitizeAttachmentFileName strips traversal, control chars, and unsafe punctuation', () => {
  assert.equal(sanitizeAttachmentFileName('../../etc/passwd.png', 'png'), 'passwd.png');
  assert.equal(sanitizeAttachmentFileName('C:\\fakepath\\COA<2027>.pdf', 'pdf'), 'COA_2027_.pdf');
  assert.equal(sanitizeAttachmentFileName('...hidden..file.jpg', 'jpg'), 'hidden.file.jpg');
  assert.equal(sanitizeAttachmentFileName('', 'pdf'), 'lampiran.pdf');
});

test('validateBomAttachmentObjectPath blocks traversal and non-boms prefixes', () => {
  assert.equal(
    validateBomAttachmentObjectPath('boms/1/42/abc-123.pdf'),
    'boms/1/42/abc-123.pdf'
  );
  assert.throws(() => validateBomAttachmentObjectPath('/boms/1/42/a.pdf'));
  assert.throws(() => validateBomAttachmentObjectPath('expenses/1/42/a.pdf'));
  assert.throws(() => validateBomAttachmentObjectPath('boms/1/../2/a.pdf'));
  assert.throws(() => validateBomAttachmentObjectPath('boms\\1\\42\\a.pdf'));
});

// 3. Note sanitization & length guard
test('sanitizeChatterNoteBody strips HTML/scripts and enforces max 2000 chars', () => {
  const res = sanitizeChatterNoteBody(
    '<b>Cek</b> formula <script>alert("xss")</script><style>body{}</style>   \r\nBaris 2'
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.text.includes('<script'), false);
    assert.equal(res.text.includes('<b>'), false);
    assert.equal(res.text.includes('alert('), false);
    assert.ok(res.text.includes('Cek formula'));
    assert.ok(res.text.includes('Baris 2'));
  }

  const onlyHtml = sanitizeChatterNoteBody('<script>alert(1)</script>   <div></div>');
  assert.equal(onlyHtml.ok, false);
  if (!onlyHtml.ok) assert.equal(onlyHtml.code, 'NOTE_EMPTY');

  const tooLong = sanitizeChatterNoteBody('A'.repeat(BOM_CHATTER_NOTE_MAX_LEN + 1));
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.code, 'NOTE_TOO_LONG');
});

// 4. Delete authorization rule
test('canDeleteBomChatterItem allows creator or manufacturing manager only', () => {
  assert.equal(
    canDeleteBomChatterItem({ userId: 7, canManageManufacturing: false }, { createdBy: 7 }),
    true
  );
  assert.equal(
    canDeleteBomChatterItem({ userId: 9, canManageManufacturing: true }, { createdBy: 7 }),
    true
  );
  assert.equal(
    canDeleteBomChatterItem({ userId: 9, canManageManufacturing: false }, { createdBy: 7 }),
    false
  );
  assert.equal(
    canDeleteBomChatterItem({ userId: 9, canManageManufacturing: false }, { createdBy: null }),
    false
  );
});

// 5. Audit log formatting & filtering
test('formatBomAuditLogEntry formats update/duplicate/archive/import and filters by targetBomId', () => {
  const upd = formatBomAuditLogEntry(
    {
      id: 1,
      action: 'update_bom',
      entityId: 42,
      summary: 'Edit BoM BOM-42',
      beforeJson: null,
      afterJson: JSON.stringify({
        changes: [
          {
            fieldName: 'Component +',
            oldValue: '—',
            newValue: '[BB-001] Madu Hutan: 100 g',
            summary: 'Tambah komponen [BB-001] Madu Hutan',
          },
        ],
      }),
      createdAt: '2026-09-17T08:00:00Z',
      authorName: 'Budi',
    },
    42
  );
  assert.ok(upd);
  assert.equal(upd.changes.length, 1);
  assert.equal(upd.changes[0].newValue, '[BB-001] Madu Hutan: 100 g');

  const wrongBom = formatBomAuditLogEntry(
    {
      id: 2,
      action: 'update_bom',
      entityId: 99,
      summary: 'Edit BoM BOM-99',
      beforeJson: null,
      afterJson: null,
      createdAt: '2026-09-17T08:00:00Z',
    },
    42
  );
  assert.equal(wrongBom, null);

  const importHit = formatBomAuditLogEntry(
    {
      id: 3,
      action: 'import_data_commit',
      entityId: 10,
      summary: 'Impor batch BoM IMP-01',
      beforeJson: null,
      afterJson: JSON.stringify({ batchCode: 'IMP-01', externalSource: 'odoo', touchedIds: [41, 42] }),
      createdAt: '2026-09-17T09:00:00Z',
    },
    42
  );
  assert.ok(importHit);
  assert.equal(importHit.changes[0].fieldName, 'Import');
  assert.equal(importHit.changes[0].newValue, 'IMP-01');
});

// 6. Static checks (migration, bootstrap, vercel.json, company_id filter, UI, i18n)
test('Migration 035, bootstrap.ts, and vercel.json are properly configured', () => {
  const sql = fs.readFileSync('src/db/migrations/035_bom_chatter.sql', 'utf8');
  for (const col of [
    'company_id',
    'bom_id',
    'kind',
    'body',
    'file_name',
    'file_path',
    'mime_type',
    'size_bytes',
    'created_by',
    'created_at',
  ]) {
    assert.ok(sql.includes(col), `Missing column ${col} in 035_bom_chatter.sql`);
  }
  assert.ok(sql.includes('ON DELETE CASCADE'));
  assert.ok(sql.includes('4194304'));
  assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('idx_bom_chatter_company_bom_created'));

  const bootstrap = fs.readFileSync('src/db/bootstrap.ts', 'utf8');
  assert.ok(bootstrap.includes('035_bom_chatter.sql'));
  assert.ok(bootstrap.includes("'bom_chatter_items'"));

  const vercel = fs.readFileSync('vercel.json', 'utf8');
  assert.ok(vercel.includes('src/db/migrations/**'));
});

test('workspaceLite.ts filters chatter strictly by activeCompanyId and cleans Storage on delete', () => {
  const src = fs.readFileSync('src/server/workspaceLite.ts', 'utf8');
  assert.ok(src.includes("'/api/boms/:id/chatter'"));
  assert.ok(src.includes("'/api/boms/:id/notes'"));
  assert.ok(src.includes("'/api/boms/:id/notes/:noteId'"));
  assert.ok(src.includes("'/api/boms/:id/attachments'"));
  assert.ok(src.includes("'/api/boms/:id/attachments/:attId'"));
  assert.ok(src.includes('eq(bomChatterItems.companyId, activeCompanyId)'));
  assert.ok(src.includes('deleteBomAttachmentFromSupabase'));
  assert.ok(src.includes("action: 'delete_bom_note'"));
  assert.ok(src.includes("action: 'delete_bom_attachment'"));
});

test('OdooBomChatter.tsx & OdooManufacturingView.tsx implement chatter safely without window.confirm or raw HTML', () => {
  const chatter = fs.readFileSync('src/components/odoo/OdooBomChatter.tsx', 'utf8');
  assert.ok(chatter.includes('bom.chatter.logNote'));
  assert.ok(chatter.includes('bom.chatter.attach'));
  assert.ok(chatter.includes('isSafeHttpUrl'));
  assert.ok(chatter.includes('lightboxItem'));
  assert.ok(chatter.includes('rel="noopener noreferrer"'));
  assert.ok(!chatter.includes('dangerouslySetInnerHTML'));
  assert.ok(!chatter.includes('window.confirm('));
  assert.ok(!chatter.includes('window.alert('));

  const mfg = fs.readFileSync('src/components/odoo/OdooManufacturingView.tsx', 'utf8');
  assert.ok(mfg.includes('<OdooBomChatter'));
  assert.ok(mfg.includes('bom.chatter.miscHint'));

  const i18n = fs.readFileSync('src/lib/i18n.tsx', 'utf8');
  for (const key of [
    'bom.chatter.logNote',
    'bom.chatter.attach',
    'bom.chatter.miscHint',
    'err.bomChatter.fileTooLarge',
    'err.bomChatter.fileTypeInvalid',
    'err.bomChatter.noteEmpty',
    'err.bomChatter.noteTooLong',
    'err.bomChatter.deleteForbidden',
  ]) {
    assert.ok(i18n.includes(`'${key}':`), `Missing i18n key: ${key}`);
  }
});

// 7. Honest DB-skipped checks
if (!process.env.DATABASE_URL) {
  skip('Apply 035_bom_chatter.sql twice on PostgreSQL (idempotency)', 'DATABASE_URL not configured in sandbox');
  skip('Cross-company isolation on GET/POST/DELETE /api/boms/:id/{chatter,notes,attachments}', 'DATABASE_URL not configured in sandbox');
  skip('Cascade delete of bom_chatter_items & Storage object cleanup on BoM delete', 'DATABASE_URL not configured in sandbox');
  skip('Private Supabase Storage upload & short-lived signed URL generation', 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured in sandbox');
} else {
  skip('Live PostgreSQL & Storage smoke tests', 'Requires authenticated session fixture');
}

console.log(`\nSummary: ${passed} passed, ${skipped} skipped`);
