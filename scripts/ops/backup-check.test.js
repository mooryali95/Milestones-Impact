// OPS-N02 وOPS-02: النسخة تشمل sspdf بعدد صفوفه، وشهادة التمرين الحقيقي عمرها دون 35 يومًا
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCoverage, checkDrill, EXPECTED_SCHEMAS } from './backup-check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const rows = { 'leaders.participants': 4, 'public.contact_requests': 1, 'auth.users': 3, 'sspdf.documents': 5 };

describe('تغطية المخططات (OPS-N02)', () => {
  it('sspdf من المخططات المتوقعة، وافتراضي backup.sh يشملها', () => {
    expect(EXPECTED_SCHEMAS).toEqual(['leaders', 'public', 'auth', 'sspdf']);
    expect(read('scripts/ops/backup.sh')).toContain('SCHEMAS="${BACKUP_SCHEMAS:-leaders,public,auth,sspdf}"');
  });
  it('نسخة بلا sspdf تفشل، وبه بلا عدد صفوف تفشل، والكاملة تمر', () => {
    expect(checkCoverage({ schemas: 'leaders,public,auth', rows })).toEqual([expect.stringContaining('المخطط sspdf غائب')]);
    const { 'sspdf.documents': _, ...noSspdf } = rows;
    expect(checkCoverage({ schemas: 'leaders,public,auth,sspdf', rows: noSspdf })).toEqual([expect.stringContaining('sspdf بلا عدد صفوف')]);
    expect(checkCoverage({ schemas: 'leaders,public,auth,sspdf', rows })).toEqual([]);
    expect(checkCoverage({ schemas: 'tables:leaders.participants', rows }).length).toBe(4);
  });
  it('backup.sh يعدّ جداول sspdf من الفهرس، وbackup.yml يفحص البيان بعد النسخ', () => {
    expect(read('scripts/ops/backup.sh')).toMatch(/n\.nspname = 'sspdf' and c\.relkind in \('r', 'p'\)/);
    const b = read('.github/workflows/backup.yml');
    expect(b.indexOf('run: bash scripts/ops/backup.sh')).toBeLessThan(b.indexOf('node scripts/ops/backup-check.mjs --manifest='));
  });
});

describe('شهادة التمرين (OPS-02)', () => {
  const now = Date.parse('2026-12-05T06:47:00Z');
  const cert = { ok: true, at: '2026-11-20T10:00:00Z', schemas: ['leaders', 'public', 'auth', 'sspdf'], rpo_hours: 9, restore_seconds: 120 };
  it('لا شهادة: يفشل (حال اليوم)', () => {
    expect(checkDrill(null, now).issues).toEqual([expect.stringContaining('لا شهادة تمرين')]);
  });
  it('شهادة حديثة كاملة تمر، وأقدم من 35 يومًا أو بلا sspdf أو غير ناجحة تفشل', () => {
    expect(checkDrill(cert, now)).toEqual({ age_days: 14, issues: [] });
    expect(checkDrill({ ...cert, at: '2026-10-25T00:00:00Z' }, now).issues).toEqual([expect.stringContaining('فوق 35')]);
    expect(checkDrill({ ...cert, schemas: ['leaders', 'public', 'auth'] }, now).issues).toEqual([expect.stringContaining('sspdf')]);
    expect(checkDrill({ ...cert, ok: false }, now).issues).toEqual([expect.stringContaining('ليست لتمرين ناجح')]);
  });
  it('restore-drill.sh يرفع الشهادة بلا صفوف، وrestore-drill.yml يفحصها يوميًا ويشغّل التمرين الآلي', () => {
    const d = read('scripts/ops/restore-drill.sh');
    expect(d).toContain('put drill-latest.json "$cert" application/json');
    expect(d).toMatch(/checkCoverage/);
    const w = read('.github/workflows/restore-drill.yml');
    expect(w).toContain('run: node scripts/ops/backup-check.mjs --drill-max-days=35');
    expect(w).toContain('run: bash scripts/ops/restore-drill-selftest.sh');
    // التمرين الآلي بلا أسرار ولا بيئة
    const self = w.slice(w.indexOf('  selftest:'), w.indexOf('  attest:'));
    expect(self).not.toMatch(/secrets\.|environment:/);
  });
});
