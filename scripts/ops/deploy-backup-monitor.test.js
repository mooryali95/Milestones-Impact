// @vitest-environment node
// نشر المراقب الخارجي (deploy-backup-monitor.yml): من بيئة collect-deploy بأسرار Cloudflare وحدها، ونشر لم يحدث يُفشل السير،
// والحكم على /health وقناة التنبيه بعده (monitor-health.mjs).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { judgeGuard, judgeHealth, readBeat, readHealth, URL_VAR } from './monitor-health.mjs';

const dir = join(__dirname, '../../.github/workflows');
const wf = (f) => yaml.load(readFileSync(join(dir, f), 'utf8'));
const secretsOf = (x) => [...new Set([...JSON.stringify(x).matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]))].sort();

describe('سير نشر المراقب', () => {
  const job = wf('deploy-backup-monitor.yml').jobs.deploy;
  it('بيئة collect-deploy، ولا سر منها إلا رمز Cloudflare ورقم الحساب', () => {
    expect(job.environment).toBe('collect-deploy');
    expect(secretsOf(job)).toEqual(['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'R2_ACCOUNT_ID']);
    // مفتاح الخدمة في هذه البيئة لمن يحتاجه وحده: الجامع وجلب الزحف، فلا تتوسع قراءته بوظيفة جديدة فيها
    const readers = readdirSync(dir).filter((f) => f.endsWith('.yml')).filter((f) => Object.values(wf(f).jobs || {})
      .some((j) => j.environment === 'collect-deploy' && secretsOf(j).includes('SUPABASE_SERVICE_ROLE_KEY')));
    expect(readers).toEqual(expect.arrayContaining(['deploy-collect.yml']));
    expect(readers).not.toContain('deploy-backup-monitor.yml');
  });
  it('لا خطوة تُتخطى، وفشل wrangler لا يخفيه tee', () => {
    for (const s of job.steps) expect(s.if, s.name).toBeUndefined();
    const run = job.steps.find((s) => s.id === 'deploy').run;
    expect(run.indexOf('set -o pipefail')).toBeGreaterThan(-1);
    expect(run.indexOf('set -o pipefail')).toBeLessThan(run.indexOf('wrangler@'));
    expect(job.steps.at(-1).run).toBe('node scripts/ops/monitor-health.mjs "${{ steps.deploy.outputs.url }}"');
  });
  it('بلا رمز على main يفشل، ومن فرع آخر يفشل، وبالرمز على main يمر', () => {
    const sum = join(mkdtempSync(join(tmpdir(), 'mon-')), 's.md');
    const run = (env) => spawnSync('bash', ['-e', '-c', job.steps[0].run], { encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: sum, ...env } });
    const main = 'refs/heads/main';
    const none = run({ GITHUB_REF: main, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: 'a' });
    expect(none.status).toBe(1); expect(none.stdout).toMatch(/::error::CLOUDFLARE_API_TOKEN/);
    expect(run({ GITHUB_REF: 'refs/heads/x', CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'a' }).status).toBe(2);
    expect(run({ GITHUB_REF: main, CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'a' }).status).toBe(0);
  });
});

describe('الحكم على /health بعد النشر', () => {
  const body = (alerts, ok = true) => JSON.stringify({ ok, ...(alerts ? { alerts } : {}) });
  const off = { slack: false, mail: false, delivered: { slack: false, mail: false } };
  it('بلا قناة تنبيه: تحذير يسمّي الزوجين ومكانهما', () => {
    const v = judgeHealth(200, body(off));
    expect(v.ok).toBe(true);
    expect(v.lines).toHaveLength(1);
    expect(v.lines[0]).toMatch(/^::warning::.*Cloudflare.*mi-backup-monitor.*Variables and Secrets.*SLACK_BOT_TOKEN وSLACK_CHANNEL.*RESEND_API_KEY وALERT_TO/);
  });
  it('قناة واحدة تكفي بلا تحذير، والنسخة المتأخرة تحذير لا فشل، ورد غير ذلك فشل', () => {
    expect(judgeHealth(200, body({ ...off, slack: true }))).toMatchObject({ ok: true, lines: [] });
    expect(judgeHealth(503, body({ ...off, mail: true }, false))).toMatchObject({ ok: true, lines: [expect.stringMatching(/^::warning::.*stale/)] });
    expect(judgeHealth(404, 'x')).toMatchObject({ ok: false, retry: true });
  });
  it('ينتظر النسخة الجديدة من العامل، ويفشل إن لم تظهر', async () => {
    const replies = [new Error('dns'), body(null), body({ ...off, slack: true })];
    const fetchImpl = async () => { const r = replies.shift(); if (r instanceof Error) throw r; return new Response(r); };
    expect((await readHealth('https://m', { fetchImpl, waitMs: 0 })).verdict.ok).toBe(true);
    expect((await readHealth('https://m', { fetchImpl: async () => new Response(body(null)), waitMs: 0, tries: 3 })).verdict.ok).toBe(false);
  });
});

describe('الموعد يعمل بعد النشر', () => {
  const now = () => Date.parse('2026-12-24T10:00:00Z');
  const serve = (list) => async () => { const at = list.length > 1 ? list.shift() : list[0]; if (at instanceof Error) throw at; return new Response(JSON.stringify({ ok: !!at, at }), { status: at ? 200 : 503 }); };
  it('ينتظر أول فحص، ويفشل إن لم يجر أو كان قديمًا', async () => {
    expect(await readBeat('https://m', { fetchImpl: serve([null, new Error('net'), '2026-12-24T09:59:50Z']), waitMs: 0, now })).toEqual({ ok: true, at: '2026-12-24T09:59:50Z' });
    for (const at of [null, '2026-12-24T07:00:00Z']) expect((await readBeat('https://m', { fetchImpl: serve([at]), waitMs: 0, tries: 3, now })).ok).toBe(false);
  });
});

describe('الحارس الليلي يقرأ المراقب، فلا يبقى صامتًا بلا علم أحد', () => {
  const now = Date.parse('2026-12-24T17:41:00Z');
  const H = (alerts, status = 200) => ({ status, text: JSON.stringify({ ok: status === 200, alerts }) });
  const U = (at, down = []) => ({ status: down.length ? 503 : 200, text: JSON.stringify({ ok: !down.length, down, at }) });
  const fresh = U('2026-12-24T17:00:00Z');
  const none = { slack: false, mail: false }, on = { slack: true, mail: false, delivered: { slack: true, mail: false } };
  it('أحمر: بلا قناة، أو قناة لم تصلها رسالة التحقق، أو جدولة متوقفة، أو مراقب لا يجيب', () => {
    expect(judgeGuard(H({ ...none, delivered: none }), fresh, now)).toMatchObject({ ok: false, problems: [expect.stringMatching(/بلا قناة تنبيه.*SLACK_BOT_TOKEN وSLACK_CHANNEL.*RESEND_API_KEY وALERT_TO/)] });
    expect(judgeGuard(H({ ...on, delivered: none }), fresh, now)).toMatchObject({ ok: false, problems: [expect.stringContaining('لم تصلها رسالة التحقق')] });
    for (const at of ['2026-12-24T15:00:00Z', null]) expect(judgeGuard(H(on), U(at), now)).toMatchObject({ ok: false, problems: [expect.stringContaining('متوقف')] });
    expect(judgeGuard({ status: 0, text: '' }, { status: 0, text: '' }, now).problems).toHaveLength(2);
  });
  it('أخضر حين يصل التنبيه وتعمل الجدولة، ولا يحمرّ بعطل في المنصة ولا بنسخة متأخرة', () => {
    expect(judgeGuard(H(on), fresh, now)).toEqual({ ok: true, problems: [] });
    expect(judgeGuard(H(on, 503), U('2026-12-24T17:40:00Z', ['leaders-api']), now).ok).toBe(true);
  });
  it('وظيفة مستقلة بلا أسرار ولا تخطٍّ، والعنوان من متغير المستودع، وبلاه تحمرّ وتقول ما يُضبط وأين', () => {
    const job = wf('nightly-watch.yml').jobs.monitor;
    expect(secretsOf(job)).toEqual([]);
    for (const s of job.steps) expect([s.if, s['continue-on-error']]).toEqual([undefined, undefined]);
    expect(job.steps.at(-1).run).toBe('node scripts/ops/monitor-health.mjs --guard "$BACKUP_MONITOR_URL"');
    expect(job.steps.at(-1).env).toEqual({ [URL_VAR]: `\${{ vars.${URL_VAR} }}` });
    expect(JSON.stringify(wf('probe.yml'))).not.toMatch(/monitor-health/);      // المسبار لا يحمرّ إلا بتعطل
    const r = spawnSync(process.execPath, [join(__dirname, 'monitor-health.mjs'), '--guard', ''], { encoding: 'utf8', env: { PATH: process.env.PATH } });
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/::error::.*BACKUP_MONITOR_URL/);
  });
});
