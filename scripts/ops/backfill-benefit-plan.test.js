// تعبئة خط أساس المنافع: مخرجات --quiet بلا بيانات مشاركين، ورفض --quiet مع --confirm، وسير العدّ اليدوي.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { quietReport } from '../backfill-benefit-plan-output.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe('quietReport', () => {
  const pid = '3f2b8c1e-9a4d-4e7f-b2c1-0d9e8f7a6b5c';
  const logs = [`${pid}: منفعة «تدريب القادة الميداني» 1200 → 1450`, `${pid}: فشل: column secret_value missing`];
  const result = { candidates: 500, pinned: 0, rebuilt: 3, changed: 2, failed: 1, dry: true, valuesConfirmed: 1,
    kinds: { match: 497, values: 1, structure: 1 },
    diffs: [{ participant_id: pid, title: 'تدريب القادة الميداني', before: 1200, after: 1450 }],
    failures: [{ participant_id: pid, error: 'column secret_value missing' }], log: logs };
  const out = quietReport(result, 500).join('\n');
  it('أعداد وحدها بلا معرّف ولا عنوان ولا قيمة ولا نص خطأ', () => {
    expect(out).not.toMatch(UUID);
    for (const s of ['تدريب القادة', '1200', '1450', 'secret_value', 'participant_id']) expect(out).not.toContain(s);
    expect(out).toContain('الفئات: مطابقة 497 · قيم وحدها 1 (منها 1 أكّد راعيها مراجعة بعد التحديث) · بنية 1 · تعذرت قراءتها 1');
    expect(JSON.parse(quietReport(result, 500)[1])).toEqual({ candidates: 500, pinned: 0, rebuilt: 3, changed: 2, failed: 1,
      kinds: { match: 497, values: 1, structure: 1 }, valuesConfirmed: 1, dry: true });
  });
  it('تحذير حين يبلغ المرشحون الحد وحده', () => {
    expect(out).toContain('قد يوجد أكثر من 500 مرشح، العدّ ناقص');
    expect(quietReport({ ...result, candidates: 12 }, 500).join('\n')).not.toContain('العدّ ناقص');
  });
});

describe('سير العدّ اليدوي', () => {
  const src = read('.github/workflows/backfill-benefit-plan-dry-run.yml');
  const wf = yaml.load(src);
  const job = Object.values(wf.jobs)[0];
  const cmd = job.steps.map((s) => s.run || '').join('\n');
  it('يدوي بلا مدخلات ولا تثبيت', () => {
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
    expect(wf.on.workflow_dispatch?.inputs).toBeUndefined();
    expect(src).not.toContain('--confirm');
    expect(src).not.toContain('${{ inputs.');
    expect(cmd).toContain('backfill-benefit-plan.ts --dry-run --quiet');
    expect(cmd).not.toContain('|| true');
    expect(cmd).toContain('deno run --lock=deno.lock --frozen --node-modules-dir=none ');
  });
  it('بيئة prod-tour وصلاحية قراءة ومن main وحده', () => {
    expect(job.environment).toBe('prod-tour');
    expect(wf.permissions).toEqual({ contents: 'read' });
    expect(job.steps[0].run).toContain('refs/heads/main');
  });
});

describe('--quiet مقصور على --dry-run', () => {
  const deno = process.env.DENO_BIN || 'deno';
  const run = (...a) => spawnSync(deno, ['run', '--allow-env', '--allow-read', '../../scripts/backfill-benefit-plan.ts', ...a],
    { cwd: join(root, 'supabase/functions'), env: { ...process.env, DENO_NO_PACKAGE_JSON: '1', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' }, encoding: 'utf8' });
  const has = spawnSync(deno, ['--version']).status === 0;
  it.skipIf(!has)('يرفض --quiet مع --confirm أو بدون --dry-run', () => {
    for (const a of [['--quiet', '--confirm'], ['--quiet'], ['--dry-run', '--quiet', '--confirm']]) {
      const r = run(...a);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('--quiet');
    }
  });
  // يبلغ قراءة القاعدة ويُفشلها (عنوان لا يرد بأسرار وهمية): must() في core.ts يطبع كائن الخطأ قبل الرمي، فلا يُطبع منه شيء
  it.skipIf(!has)('فشل قراءة القاعدة في --quiet يطبع «فشلت التعبئة» وحدها', () => {
    const r = spawnSync(deno, ['run', '--allow-env', '--allow-read', '--allow-net', '../../scripts/backfill-benefit-plan.ts', '--dry-run', '--quiet'],
      { cwd: join(root, 'supabase/functions'), env: { ...process.env, DENO_NO_PACKAGE_JSON: '1', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'dummy-key', LEADERS_TOKEN_PEPPER: 'dummy-pepper' }, encoding: 'utf8', timeout: 60000 });
    expect(r.status).toBe(1);
    expect(r.stderr.trim()).toBe('فشلت التعبئة');
    expect(r.stdout.trim()).toBe('');
  });
  it.skipIf(!has)('فشل التحميل في --quiet يطبع «فشلت التعبئة» وحدها بلا أثر خطأ', () => {
    const r = run('--dry-run', '--quiet');
    expect(r.status).toBe(1);
    expect(r.stderr.trim()).toBe('فشلت التعبئة');
    expect(r.stdout.trim()).toBe('');
  });
});
