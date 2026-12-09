// قراءة الأقسام البطيئة: تحليل الأسطر وتجميعها بلا رسالة خام، ونوافذ 24 ساعة، وسير العمل يدوي في بيئة supabase من main
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { aggregate, fetchMessages, parseLine, SQL, toMarkdown, windows } from './edge-slow-parts.mjs';

const root = join(__dirname, '../..');

describe('edge-slow-parts', () => {
  it('يحلل أسطر الخادم الثلاثة بصيغتها في المصدر', () => {
    expect(parseLine('leaders-api slow-part participants 2140ms')).toEqual({ kind: 'slow-part', name: 'participants', ms: 2140 });
    expect(parseLine('leaders-api deferred-part panel_items >1500ms')).toEqual({ kind: 'deferred-part', name: 'panel_items', ms: 1500 });
    expect(parseLine('leaders-api slow xp.dashboard 6200ms')).toEqual({ kind: 'slow', name: 'xp.dashboard', ms: 6200 });
    expect(parseLine('leaders-api slow xp.reviews 9000ms auth=2500 run=6500')).toEqual({ kind: 'slow', name: 'xp.reviews', ms: 9000, auth: 2500, run: 6500 });
    expect(aggregate(['leaders-api slow x 3000ms auth=1000 run=2000', 'leaders-api slow x 5000ms auth=3000 run=2000'])[0].auth50).toBe(1000);
    expect(parseLine('something else')).toBeNull();
    const pd = readFileSync(join(root, 'supabase/functions/leaders-api/preload-deadline.js'), 'utf8');
    expect(pd).toContain('`leaders-api slow-part ${name} ${Math.round(dt)}ms`');
    expect(pd).toContain('`leaders-api deferred-part ${name} >${ms}ms`');
    expect(readFileSync(join(root, 'supabase/functions/leaders-api/index.ts'), 'utf8')).toContain('`leaders-api slow ${action} ${Math.round(auth + run)}ms auth=${Math.round(auth)} run=${Math.round(run)}`');
  });
  it('يجمع بالنوع والاسم، والأثقل أولًا', () => {
    const rows = aggregate(['leaders-api slow-part a 1000ms', 'leaders-api slow-part a 3000ms', 'leaders-api slow-part b 1200ms', 'noise']);
    expect(rows[0]).toEqual({ kind: 'slow-part', name: 'a', count: 2, p50: 1000, p95: 3000, max: 3000, auth50: null });
    expect(rows[1].name).toBe('b');
  });
  it('الجدول أسماء وأرقام وحدها، وبلا أسطر رسالة واضحة', () => {
    expect(toMarkdown([], 24)).toContain('لا أسطر بطء');
    const md = toMarkdown(aggregate(['leaders-api slow-part a 1000ms']), 24);
    expect(md).toContain('| slow-part | a | 1 | 1000 | 1000 | 1000 | - |');
  });
  it('نوافذ 24 ساعة تغطي المدة كلها', () => {
    const now = Date.parse('2026-12-09T00:00:00Z');
    expect(windows(24, now)).toEqual([['2026-12-08T00:00:00.000Z', '2026-12-09T00:00:00.000Z']]);
    const w = windows(30, now);
    expect(w).toHaveLength(2);
    expect(w[1]).toEqual(['2026-12-07T18:00:00.000Z', '2026-12-08T00:00:00.000Z']);
  });
  it('يطلب واجهة السجلات بالرمز ويأخذ event_message وحدها، ويُفشل عند الخطأ', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ result: [{ event_message: 'leaders-api slow x 1ms', timestamp: 1 }] }) }));
    const got = await fetchMessages({ token: 't', ref: 'r', hours: 24, now: 0, fetchImpl: f });
    expect(got).toEqual(['leaders-api slow x 1ms']);
    const [u, o] = f.mock.calls[0];
    expect(u.pathname).toBe('/v1/projects/r/analytics/endpoints/logs');
    expect(SQL).toContain("from logs where source = 'function_logs'");
    expect(u.searchParams.get('sql')).toBe(SQL);
    expect(o.headers.Authorization).toBe('Bearer t');
    await expect(fetchMessages({ token: 't', ref: 'r', hours: 1, fetchImpl: async () => ({ ok: false, status: 401 }) })).rejects.toThrow('logs 401');
  });
  it('سير العمل يدوي وحده، في بيئة supabase، من main، بصلاحية قراءة', () => {
    const wf = yaml.load(readFileSync(join(root, '.github/workflows/edge-slow-parts.yml'), 'utf8'));
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
    expect(wf.permissions).toEqual({ contents: 'read' });
    const job = wf.jobs['slow-parts'];
    expect(job.environment).toBe('supabase');
    const run = job.steps.map((s) => s.run || '').join('\n');
    expect(run).toContain('refs/heads/main');
    expect(run).toContain('node scripts/ops/edge-slow-parts.mjs');
  });
});
