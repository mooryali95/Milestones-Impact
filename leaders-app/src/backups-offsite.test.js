// حراس الحزمة 3 (D09 وD13): النسخ خارج GitHub بالتشفير عند المصدر، وفحصها ومراقب حداثتها وتمرينها،
// وتجميد SSPDF بسحب صلاحياته. التمرين الكامل جُرّب على قاعدة Postgres محلية (الإيداع وتقرير الحزمة).
import { execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { encodePath, sign } from '../../scripts/ops/r2.mjs';
import { checkManifest, parseRecipients } from '../../scripts/ops/backup-check.mjs';
import { evaluate } from '../../workers/backup-monitor/index.js';
import { MAX_HOURS } from '../../workers/backup-monitor/uptime.js';
import { PII, QUERIES, render } from '../../scripts/db/sspdf-inventory.mjs';
import { gateOf } from '../../scripts/ops/pending-migrations.mjs';
import { authHeaders } from '../../scripts/db/backup-storage.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('عميل R2 بتوقيع SigV4', () => {
  it('يطابق المثال الموثق في AWS (GET Object بمدى)', () => {
    const h = sign({
      method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', region: 'us-east-1', date: new Date('2013-05-24T00:00:00Z'),
      headers: { range: 'bytes=0-9', 'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
      accessKeyId: 'AKIA' + 'IOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    });
    expect(h.authorization).toBe('AWS4-HMAC-SHA256 Credential=' + 'AKIA' + 'IOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  });
  it('يرمّز المسار جزءًا جزءًا ويبقي الفواصل', () => {
    expect(encodePath('daily/db leaders(1).gpg')).toBe('daily/db%20leaders%281%29.gpg');
  });
});

describe('فحص النسخة في R2 بلا فك تشفير', () => {
  const now = Date.parse('2026-11-07T12:00:00Z');
  const m = { at: '2026-11-07T01:00:00Z', encryption: 'public-key', rows: { 'leaders.participants': 3 }, files: [{ key: 'daily/db.dump.gpg', bytes: 10 }] };
  it('نسخة حديثة كاملة بالمفتاح العام تمر', () => {
    expect(checkManifest(m, { 'daily/db.dump.gpg': { bytes: 10 } }, now)).toEqual({ age_hours: 11, issues: [] });
  });
  it('تفشل: أقدم من 36 ساعة، أو ملف غائب أو بحجم آخر، أو بلا صفوف، أو بتشفير متماثل', () => {
    expect(checkManifest({ ...m, at: '2026-11-05T12:00:00Z' }, { 'daily/db.dump.gpg': { bytes: 10 } }, now).issues[0]).toContain('48 ساعة');
    expect(checkManifest(m, {}, now).issues).toEqual(['daily/db.dump.gpg غائب من الدلو']);
    expect(checkManifest(m, { 'daily/db.dump.gpg': { bytes: 9 } }, now).issues[0]).toContain('9 بايت');
    expect(checkManifest({ ...m, rows: {} }, { 'daily/db.dump.gpg': { bytes: 10 } }, now).issues).toEqual(['البيان بلا عدد صفوف']);
    expect(checkManifest({ ...m, encryption: 'symmetric' }, { 'daily/db.dump.gpg': { bytes: 10 } }, now).issues[0]).toContain('public-key');
  });
  it('مستلم معتمد في BACKUP_RECIPIENTS غائب من البيان يُفشل الفحص اليومي، وبلا متغير لا يُشترط', () => {
    const heads = { 'daily/db.dump.gpg': { bytes: 10 } };
    const exp = parseRecipients(' aaaa1111, BBBB2222 ');
    expect(exp).toEqual(['AAAA1111', 'BBBB2222']);
    expect(checkManifest({ ...m, recipients: ['AAAA1111', 'bbbb2222'] }, heads, now, 36, exp).issues).toEqual([]);
    expect(checkManifest({ ...m, recipients: ['AAAA1111'] }, heads, now, 36, exp).issues).toEqual(['المستلم BBBB2222 غائب من البيان (BACKUP_RECIPIENTS)']);
    expect(checkManifest(m, heads, now, 36, parseRecipients('')).issues).toEqual([]);
    expect(read('.github/workflows/restore-drill.yml')).toContain('BACKUP_RECIPIENTS: ${{ vars.BACKUP_RECIPIENTS }}');
  });
});

describe('مراقب الحداثة (Worker)', () => {
  const now = Date.parse('2026-11-07T12:00:00Z');
  it('حديثة حتى 36 ساعة كحد فحص R2 اليومي، ومتأخرة بعدها، وغيابها متأخر', () => {
    expect(MAX_HOURS).toBe(36);
    expect(read('.github/workflows/restore-drill.yml')).toContain(`--max-hours=${MAX_HOURS}`);
    // أطول فرق بين ليلتين ناجحتين منذ 2026-12-01 كان 31.6 ساعة، وليلة فائتة نحو 48
    expect(evaluate({ at: new Date(now - 31.6 * 36e5).toISOString() }, now).ok).toBe(true);
    expect(evaluate({ at: new Date(now - 48 * 36e5).toISOString() }, now).ok).toBe(false);
    expect(evaluate({ at: '2026-11-06T11:00:00Z', files: [1, 2] }, now)).toEqual({ ok: true, age_hours: 25, at: '2026-11-06T11:00:00Z', files: 2 });
    expect(evaluate({ at: '2026-11-05T23:00:00Z' }, now)).toMatchObject({ ok: false, age_hours: 37 });
    expect(evaluate(null, now).ok).toBe(false);
    expect(evaluate({ at: 'x' }, now).ok).toBe(false);
  });
  it('يعيد 503 من /health حين تتأخر، ويقرأ latest.json من ربط R2، ويحدّ البريد بمرة كل 12 ساعة', async () => {
    const src = read('workers/backup-monitor/index.js');
    expect(src).toMatch(/status: state\.ok \? 200 : 503/);
    expect(src).toMatch(/const ALERT_EVERY_MS = 12 \* 36e5;/);
    expect(read('workers/backup-monitor/wrangler.toml')).toContain('binding = "BACKUPS"');
    const { default: w } = await import('../../workers/backup-monitor/index.js');
    const env = { BACKUPS: { get: async () => ({ text: async () => JSON.stringify({ at: new Date().toISOString(), files: [] }) }) } };
    const ok = await w.fetch(new Request('https://x/health'), env);
    expect(ok.status).toBe(200);
    const stale = await w.fetch(new Request('https://x/health'), { BACKUPS: { get: async () => null } });
    expect(stale.status).toBe(503);
  });
});

describe('تنبيه المراقب إلى سلاك والبريد، ونشره من GitHub', () => {
  const stale = { at: '2026-11-01T00:00:00Z' };
  // القناتان مثبتتان سلفًا، فلا تختلط رسالة التحقق بتنبيه النسخة
  const bucket = (store = { 'monitor/channels.json': '{"slack":"x","mail":"x"}' }) => ({
    store,
    get: async (k) => (k === 'latest.json' ? { text: async () => JSON.stringify(stale) } : store[k] ? { text: async () => store[k] } : null),
    put: async (k, v) => { store[k] = v; },
  });
  const run = async (env, replies) => {
    const calls = [];
    const orig = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); return replies(String(url)); };
    try {
      const { hourly } = await import('../../workers/backup-monitor/index.js');
      await hourly(env);
    } finally { globalThis.fetch = orig; }
    return calls;
  };
  const okAll = (url) => new Response(JSON.stringify({ ok: true }), { status: 200 });
  it('نسخة متأخرة تُنشر في قناة سلاك بسببها وحده، وتبدأ مهلة الـ12 ساعة', async () => {
    const b = bucket();
    const calls = await run({ BACKUPS: b, SLACK_BOT_TOKEN: 'test-token', SLACK_CHANNEL: 'C123' }, okAll);
    expect(calls.map((c) => c.url)).toEqual(['https://slack.com/api/chat.postMessage']);
    expect(calls[0].body.channel).toBe('C123');
    expect(calls[0].body.text).toMatch(/^⚠️ النسخ الاحتياطي متأخر: آخر نسخة عمرها \d+ ساعة، فوق 36\nافتح آخر تشغيل وأعده: https:\/\/github\.com\/\S+backup\.yml\nالدليل: RUNBOOK\.md §4$/);
    expect(JSON.parse(b.store['monitor/last-alert.json']).sent).toEqual(['slack']);
    expect(await run({ BACKUPS: b, SLACK_BOT_TOKEN: 'test-token', SLACK_CHANNEL: 'C123' }, okAll)).toEqual([]);
  });
  it('القناتان معًا، وبلا أسرار لا طلب، وفشل القناتين لا يبدأ المهلة فيُعاد في الساعة التالية', async () => {
    const both = await run({ BACKUPS: bucket(), SLACK_BOT_TOKEN: 't', SLACK_CHANNEL: 'C1', RESEND_API_KEY: 'k', ALERT_TO: 'ops@example.com' }, okAll);
    expect(both.map((c) => c.url).sort()).toEqual(['https://api.resend.com/emails', 'https://slack.com/api/chat.postMessage']);
    expect(await run({ BACKUPS: bucket() }, okAll)).toEqual([]);
    const b = bucket();
    await run({ BACKUPS: b, SLACK_BOT_TOKEN: 't', SLACK_CHANNEL: 'C1' }, () => new Response(JSON.stringify({ ok: false, error: 'not_in_channel' }), { status: 200 }));
    expect(b.store['monitor/last-alert.json']).toBeUndefined();
  });
  it('سير النشر يفشل بلا رمز Cloudflare ولا يتخطى، وwrangler بإصدار مثبّت، ولا يمر به سر تنبيه', () => {
    const t = read('.github/workflows/deploy-backup-monitor.yml');
    expect(t).toMatch(/if \[ -z "\$CLOUDFLARE_API_TOKEN" \]; then\n\s+echo "::error::/);
    expect(t).not.toMatch(/skip=true|outputs\.skip/);
    expect(t).toMatch(/npx --yes wrangler@\d+\.\d+\.\d+ deploy/);
    expect(t).toContain("secrets.CLOUDFLARE_ACCOUNT_ID || secrets.R2_ACCOUNT_ID");
    expect(t).toContain("- 'workers/backup-monitor/**'");
    for (const s of ['SLACK_BOT_TOKEN', 'RESEND_API_KEY', 'ALERT_TO']) expect(t.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n'), s).not.toContain(s);
    expect(read('RUNBOOK.md')).toContain('deploy-backup-monitor.yml');
  });
});

describe('سكربتا النسخ والتمرين وسيرا العمل', () => {
  const bash = (f) => spawnSync('bash', ['-n', join(root, f)], { encoding: 'utf8' });
  it('السكربتان سليمان نحويًا، ويشفّران بالمفتاح العام، ويرفضان حفظ نسخة غير مشفرة', () => {
    for (const f of ['scripts/ops/backup.sh', 'scripts/ops/restore-drill.sh']) expect(bash(f).status, f).toBe(0);
    const b = read('scripts/ops/backup.sh');
    expect(b).toMatch(/--trust-model always "\$\{RCPT\[@\]\}" --encrypt/);
    expect(b).toMatch(/RCPT\+=\(--recipient-file "\$k"\)/);
    expect(b).toContain('لا مفتاح عام ولا عبارة مرور: لا تُحفظ نسخة غير مشفرة');
    expect(b).toMatch(/BACKUP_SCHEMAS:-leaders,public,auth,sspdf/);
    expect(b).toMatch(/'auth\.users', \(select count\(\*\) from auth\.users\)/);
    expect(b).toMatch(/put latest\.json "\$manifest" application\/json/);
  });
  // ops-2 (2026-11-10): التشغيل اليدوي 03:37 كتب daily/db-…-2026-11-10.dump.gpg تحت قفل الاحتفاظ، ففشل المجدول 07:33
  // بـ409 ObjectLockedByBucketPolicy. السكربت الحقيقي بأدوات مزيفة (pg_dump وpsql وgpg والوقت) بلا قاعدة ولا R2
  it.skipIf(process.platform !== 'linux')('تشغيلان في اليوم نفسه يكتبان كائنات مختلفة، فلا يصطدم الثاني بقفل الاحتفاظ', () => {
    const bin = mkdtempSync(join(tmpdir(), 'mi-backup-bin-'));
    const out = mkdtempSync(join(tmpdir(), 'mi-backup-out-'));
    const tool = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
    const realDate = spawnSync('bash', ['-c', 'command -v date'], { encoding: 'utf8' }).stdout.trim();
    try {
      tool('pg_dump', '[ "$1" = --version ] && { echo "pg_dump (PostgreSQL) 17.2"; exit 0; }; echo dump');
      tool('psql', '[ "$1" = --version ] && { echo "psql (PostgreSQL) 17.2"; exit 0; }; echo \'{"leaders.participants":1}\'');
      tool('gpg', 'while [ $# -gt 1 ]; do [ "$1" = -o ] && { o="$2"; shift; }; shift; done; cp "$1" "$o"');
      tool('date', `exec ${realDate} -d "$FAKE_NOW" "$@"`);
      const run = (at) => {
        const r = spawnSync('bash', [join(root, 'scripts/ops/backup.sh')], {
          encoding: 'utf8',
          env: { PATH: `${bin}:${process.env.PATH}`, HOME: process.env.HOME || tmpdir(), FAKE_NOW: at, SUPABASE_DB_URL: 'postgres://fake', BACKUP_PASSPHRASE: 'x', BACKUP_OUT: out },
        });
        expect(r.status, r.stderr).toBe(0);
        return JSON.parse(r.stdout.trim().split('\n').pop());
      };
      const first = run('2026-11-10T03:37:12Z');
      const second = run('2026-11-10T07:33:36Z');
      const keys = (m) => m.files.map((f) => f.key);
      expect(first.day).toBe('2026-11-10');
      expect(second.day).toBe('2026-11-10');
      expect(keys(first)).toEqual(['daily/db-leaders-public-auth-sspdf-2026-11-10T033712Z.dump.gpg']);
      expect(keys(second)).toEqual(['daily/db-leaders-public-auth-sspdf-2026-11-10T073336Z.dump.gpg']);
      // في المجلد المحلي (تشغيل المالك من جهازه) لا يكتب الثاني فوق الأول
      expect(readdirSync(out).sort()).toEqual([
        'db-leaders-public-auth-sspdf-2026-11-10T033712Z.dump.gpg', 'db-leaders-public-auth-sspdf-2026-11-10T073336Z.dump.gpg',
        'manifest-leaders-public-auth-sspdf-2026-11-10T033712Z.json', 'manifest-leaders-public-auth-sspdf-2026-11-10T073336Z.json',
      ]);
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(out, { recursive: true, force: true });
    }
  });
  // قرار المالك 2026-11-17: محادثات «التوجيه والإرشاد» تُنسخ بنيتها بلا صفوفها، فلا تبقى في النسخة الشهرية المقفلة سنة
  // بعد حذفها من القاعدة بعد 90 يومًا. pg_dump المزيف يسجّل وسائطه، والسكربت الحقيقي يشغّله
  it.skipIf(process.platform !== 'linux')('صفوف المحادثات خارج النسخة، وبنية الجدول فيها، والإعداد يقبل جداول أخرى', () => {
    const bin = mkdtempSync(join(tmpdir(), 'mi-backup-bin-'));
    const out = mkdtempSync(join(tmpdir(), 'mi-backup-out-'));
    const log = join(bin, 'args.log');
    const tool = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
    try {
      tool('pg_dump', `[ "$1" = --version ] && { echo "pg_dump (PostgreSQL) 17.2"; exit 0; }; printf '%s\\n' "$@" >> ${log}; echo dump`);
      tool('psql', '[ "$1" = --version ] && { echo "psql (PostgreSQL) 17.2"; exit 0; }; echo \'{"leaders.participants":1}\'');
      tool('gpg', 'while [ $# -gt 1 ]; do [ "$1" = -o ] && { o="$2"; shift; }; shift; done; cp "$1" "$o"');
      const run = (extra = {}) => spawnSync('bash', [join(root, 'scripts/ops/backup.sh')], {
        encoding: 'utf8',
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: process.env.HOME || tmpdir(), SUPABASE_DB_URL: 'postgres://fake', BACKUP_PASSPHRASE: 'x', BACKUP_OUT: out, ...extra },
      });
      expect(run().status).toBe(0);
      let args = readFileSync(log, 'utf8').split('\n');
      expect(args).toContain('--exclude-table-data=leaders.guidance_messages');
      expect(args).not.toContain('--exclude-table=leaders.guidance_messages');
      expect(args).toContain('--schema=leaders');
      writeFileSync(log, '');
      expect(run({ BACKUP_EXCLUDE_DATA: 'leaders.guidance_messages,leaders.x' }).status).toBe(0);
      args = readFileSync(log, 'utf8').split('\n');
      expect(args).toEqual(expect.arrayContaining(['--exclude-table-data=leaders.guidance_messages', '--exclude-table-data=leaders.x']));
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(out, { recursive: true, force: true });
    }
  });
  // نقل التشفير إلى المفتاح العام (2026-11-14): gpg بملف فيه كتلتان يشفّر للأولى وحدها بصمت، فمفتاح احتياطي يُلصق
  // مع مفتاح المالك في السر كان سيُهمل. السكربت الحقيقي وgpg الحقيقي بمفتاحين مولّدين للاختبار، بلا قاعدة ولا R2
  const hasGpg = spawnSync('gpg', ['--version']).status === 0;
  // CI يثبّت gpg وage ويضبط REQUIRE_CRYPTO_TOOLS (ci.yml، خطوة Install gpg and age): غيابهما هناك فشل لا تخطٍّ صامت
  it.runIf(!!process.env.REQUIRE_CRYPTO_TOOLS)('أدوات التشفير مثبتة حيث تُطلب، فلا تُتخطى اختباراتها', () => {
    expect(hasGpg, 'gpg').toBe(true);
    expect(spawnSync('age', ['--version']).status === 0 && spawnSync('age-keygen', ['--version']).status === 0, 'age').toBe(true);
  });
  it.skipIf(process.platform !== 'linux' || !hasGpg)('يشفّر لكل مفتاح في BACKUP_PUBLIC_KEY ويكتب بصماتها، فيفك كل مستلم وحده', () => {
    const base = mkdtempSync(join(tmpdir(), 'mi-gpg-'));
    const bin = join(base, 'bin'); const out = join(base, 'out');
    const homes = ['a', 'b'].map((n) => join(base, n));
    for (const d of [bin, out, ...homes]) spawnSync('mkdir', ['-m', '700', '-p', d]);
    const gpg = (home, args, input) => spawnSync('gpg', ['--batch', '--pinentry-mode', 'loopback', '--passphrase', '', ...args], { env: { ...process.env, GNUPGHOME: home }, encoding: 'utf8', input });
    const tool = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
    try {
      const fprs = homes.map((h, i) => {
        expect(gpg(h, ['--quick-gen-key', `MI Backups TEST ${i}`, 'future-default', 'default', 'never']).status).toBe(0);
        return gpg(h, ['--with-colons', '--list-keys']).stdout.split('\n').find((l) => l.startsWith('fpr')).split(':')[9];
      });
      const bundle = homes.map((h) => gpg(h, ['--armor', '--export']).stdout).join('');
      expect(bundle.match(/BEGIN PGP PUBLIC KEY BLOCK/g)).toHaveLength(2);
      tool('pg_dump', '[ "$1" = --version ] && { echo "pg_dump (PostgreSQL) 17.2"; exit 0; }; echo "dump-payload"');
      tool('psql', '[ "$1" = --version ] && { echo "psql (PostgreSQL) 17.2"; exit 0; }; echo \'{"leaders.participants":1}\'');
      const run = (key) => spawnSync('bash', [join(root, 'scripts/ops/backup.sh')], {
        encoding: 'utf8',
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, GNUPGHOME: join(base, 'ci'), SUPABASE_DB_URL: 'postgres://fake', BACKUP_PUBLIC_KEY: key, BACKUP_PASSPHRASE: 'must-not-be-used', BACKUP_OUT: out },
      });
      spawnSync('mkdir', ['-m', '700', '-p', join(base, 'ci')]);
      const r = run(bundle);
      expect(r.status, r.stderr).toBe(0);
      const m = JSON.parse(r.stdout.trim().split('\n').pop());
      expect(m.encryption).toBe('public-key');
      expect(m.recipients).toEqual(fprs);
      const file = join(out, m.files[0].key.split('/').pop());
      for (const h of homes) expect(gpg(h, ['-d', file]).stdout.trim(), h).toBe('dump-payload');
      // كتلة تالفة تُفشل النسخ قبل التفريغ، ولا يسقط إلى العبارة
      const bad = run('-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nnot a key\n-----END PGP PUBLIC KEY BLOCK-----\n');
      expect(bad.status).not.toBe(0);
      expect(bad.stderr).toContain('لا تُقرأ مفتاحًا عامًا');
      // كتلة واحدة فيها المفتاحان (تصدير بلا بصمة) يشفّر بها gpg لأولهما وحده: تُرفض ولا تمر بمستلم ناقص
      const both = join(base, 'both');
      spawnSync('mkdir', ['-m', '700', '-p', both]);
      expect(gpg(both, ['--import'], bundle).status).toBe(0);
      const merged = gpg(both, ['--armor', '--export']).stdout;
      expect(merged.match(/BEGIN PGP PUBLIC KEY BLOCK/g)).toHaveLength(1);
      const one = run(merged);
      expect(one.status).not.toBe(0);
      expect(one.stderr).toContain('فيها 2 مفاتيح');
      spawnSync('gpgconf', ['--kill', 'all'], { env: { ...process.env, GNUPGHOME: both } });
      // المفتاح نفسه مرتين يبدو مستلمين في البيان وهو واحد في الملف: يُرفض
      const dup = run(bundle.split(/(?=-----BEGIN PGP PUBLIC KEY BLOCK-----)/)[0].repeat(2));
      expect(dup.status).not.toBe(0);
      expect(dup.stderr).toContain('مكرر');
    } finally {
      for (const h of [...homes, join(base, 'ci')]) spawnSync('gpgconf', ['--kill', 'all'], { env: { ...process.env, GNUPGHOME: h } });
      rmSync(base, { recursive: true, force: true });
    }
  }, 30_000);
  // age الأداة المعتمدة (2026-11-14): سطر لكل مستلم، يشفّر لكلٍّ أصلًا، والتمرين يفك بملف المفتاح الخاص
  const hasAge = spawnSync('age', ['--version']).status === 0 && spawnSync('age-keygen', ['--version']).status === 0;
  it.skipIf(process.platform !== 'linux' || !hasAge)('age: سطر لكل مستلم بتعليق وCRLF، فيفك كلٌّ وحده، والتمرين يستعيد بملف المفتاح، والسطر الخاطئ يُرفض قبل التفريغ', () => {
    const base = mkdtempSync(join(tmpdir(), 'mi-age-'));
    const bin = join(base, 'bin'); const out = join(base, 'out');
    for (const d of [bin, out]) spawnSync('mkdir', ['-p', d]);
    const tool = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
    try {
      const ids = ['owner', 'escrow'].map((n) => {
        const file = join(base, `${n}.key`);
        expect(spawnSync('age-keygen', ['-o', file]).status).toBe(0);
        return { file, pub: readFileSync(file, 'utf8').match(/age1[0-9a-z]{58}/)[0] };
      });
      tool('pg_dump', '[ "$1" = --version ] && { echo "pg_dump (PostgreSQL) 17.2"; exit 0; }; echo "dump-payload"');
      tool('psql', '[ "$1" = --version ] && { echo "psql (PostgreSQL) 17.2"; exit 0; }; echo \'{"leaders.participants":1}\'');
      const run = (key) => spawnSync('bash', [join(root, 'scripts/ops/backup.sh')], {
        encoding: 'utf8',
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, SUPABASE_DB_URL: 'postgres://fake', BACKUP_PUBLIC_KEY: key, BACKUP_PASSPHRASE: 'must-not-be-used', BACKUP_OUT: out },
      });
      // كما يلصقه المالك: سطر «Public key:» من age-keygen، وتعليق، وسطر فارغ، ونهايات Windows
      const r = run(`# owner\r\nPublic key: ${ids[0].pub}\r\n\r\n# escrow\r\n${ids[1].pub}\r\n`);
      expect(r.status, r.stderr).toBe(0);
      const m = JSON.parse(r.stdout.trim().split('\n').pop());
      expect(m).toMatchObject({ encryption: 'public-key', tool: 'age', recipients: ids.map((x) => x.pub) });
      const file = join(out, m.files[0].key.split('/').pop());
      expect(file.endsWith('.dump.age')).toBe(true);
      for (const id of ids) expect(spawnSync('age', ['-d', '-i', id.file, file], { encoding: 'utf8' }).stdout.trim(), id.file).toBe('dump-payload');
      // سطر ليس مفتاح age، أو مفتاح مكرر، يُفشل النسخ قبل التفريغ ولا يسقط إلى العبارة
      const bad = run(`${ids[0].pub}\nage1notakey\n`);
      expect(bad.status).not.toBe(0);
      expect(bad.stderr).toContain('ليس مفتاح age عامًا');
      const dup = run(`${ids[0].pub}\n${ids[0].pub}\n`);
      expect(dup.status).not.toBe(0);
      expect(dup.stderr).toContain('مكرر');
      // التمرين يطلب ملف المفتاح لنسخ age، ويذكر المتغير إن غاب
      const d = read('scripts/ops/restore-drill.sh');
      expect(d).toContain('age -d -i "$DRILL_AGE_IDENTITY" -o "${f%.age}" "$f"');
      expect(d).toContain('اضبط DRILL_AGE_IDENTITY');
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  }, 30_000);
  it('سير حذف أدوات النسخ: يدوي، ولا يحذف بلا confirm=DELETE، ولا يمس إلا أسماء نسخ القاعدة، ويفشل إن بقي شيء', () => {
    const p = read('.github/workflows/purge-backup-artifacts.yml');
    expect(p).toMatch(/on:\n\s+workflow_dispatch:/);
    expect(p).not.toMatch(/\n\s+(schedule|push|pull_request):/);
    expect(p).toMatch(/permissions:\n\s+actions: write\n/);
    expect(p).toContain("default: 'dry-run'");
    expect(p).toContain('if [ "$CONFIRM" != "DELETE" ]');
    expect(p).toContain('CONFIRM: ${{ inputs.confirm }}');          // المدخل في البيئة لا في نص الأمر
    expect(p).not.toMatch(/run: \|[\s\S]*\$\{\{ inputs\./);
    expect(p).toContain('[ "$left" = 0 ]');
    const re = new RegExp(p.match(/MATCH: '([^']+)'/)[1]);
    for (const n of ['backup-43382482794', 'leaders-2026-11-01.dump.gpg']) expect(re.test(n), n).toBe(true);
    for (const n of ['playwright-traces', 'ci-pass-1d462b38', 'integration-pass-abc', 'backup-', 'backup-12x', 'leaders-2026-11-01.dump']) expect(re.test(n), n).toBe(false);
  });
  it('backup.yml: بيئة backup لمفتاح الخدمة، وغيابه يُحمِّر التشغيل بعد رفع نسخة القاعدة لا قبله، والطبقة الثانية تشمل .age', () => {
    const b = read('.github/workflows/backup.yml');
    expect(b).toMatch(/backup:\n\s+runs-on: ubuntu-latest\n\s+timeout-minutes: 30\n(\s+#.*\n)*\s+environment: backup\n/);
    const dump = b.indexOf('run: bash scripts/ops/backup.sh');
    const files = b.indexOf('name: The private files bucket was included');
    expect(files).toBeGreaterThan(dump);
    expect(b.slice(files, files + 400)).toMatch(/-z "\$SUPABASE_SERVICE_ROLE_KEY"[\s\S]*exit 1/);
    const step = b.slice(b.indexOf('- uses: actions/upload-artifact'));
    expect(step).toContain('backup-out/*.age');
    expect(read('RUNBOOK.md')).toContain('بيئة `backup`');
  });
  it('صفحة حقائق الجهات لا تعرض ما لم يكتمل في النسخ بصيغة المنجز، وتسمي موقع الدلو', () => {
    const f = read('docs/ops/صفحة-حقائق-الجهات-v1.md');
    expect(f).toContain('شرق أمريكا الشمالية (ENAM)');
    expect(f).toContain('قيد الإكمال (14 نوفمبر)');
    expect(f).not.toContain('نسخة يومية مشفّرة خارج GitHub بقفل احتفاظ يمنع الحذف والكتابة فوقها، وتمرين استعادة شهري يفشل عند أي خطأ.');
  });
  it('backup.yml يثبّت age قبل النسخ', () => {
    const b = read('.github/workflows/backup.yml');
    expect(b.indexOf('name: Install age')).toBeGreaterThan(-1);
    expect(b.indexOf('name: Install age')).toBeLessThan(b.indexOf('run: bash scripts/ops/backup.sh'));
  });
  it('backup.yml يفشل بسرّ ناقص ولا يمر أخضر بلا نسخة', () => {
    const b = read('.github/workflows/backup.yml');
    expect(b).not.toMatch(/skip=true/);
    expect(b).toMatch(/::error::SUPABASE_DB_URL or an encryption key[^\n]*\n\s*exit 1/);
    // بلا أدوات سير في المستودع العام R2 هو المكان الوحيد للنسخة، فغياب سرّه ليلة حمراء
    expect(b).toMatch(/-z "\$R2_BUCKET" \][\s\S]*?::error::An R2 secret[^\n]*\n\s*exit 1/);
  });
  it('التمرين يفك بالمفتاح العام على bash 3.2 (macOS): لا توسيع لمصفوفة فارغة تحت set -u', () => {
    const d = read('scripts/ops/restore-drill.sh');
    expect(d).toContain('${dec[@]+"${dec[@]}"}');
    expect(d).not.toMatch(/--quiet "\$\{dec\[@\]\}"/);
  });
  it('النسخة المشفرة تُحفظ في أدوات السير ولو فشل الرفع إلى R2، ولا يُرفع منها غير المشفر والبيان', () => {
    const b = read('.github/workflows/backup.yml');
    const step = b.slice(b.indexOf('- uses: actions/upload-artifact'));
    expect(step).toMatch(/if: \$\{\{ !cancelled\(\) && github\.repository_visibility != 'public' \}\}/);
    expect(step).toContain('backup-out/*.gpg');
    expect(step).toContain('backup-out/manifest-*.json');
    expect(step).not.toMatch(/path: backup-out\/\s*$/m);
  });
  it('التمرين يفشل عند العمر والبصمة وفك التشفير والخطأ غير المتوقع وعدد الصفوف وعينة الدلو', () => {
    const d = read('scripts/ops/restore-drill.sh');
    for (const s of ['DRILL_MAX_AGE_HOURS:-36', 'لا تطابق البيان', 'تعذّر فك تشفير', 'أخطاء استعادة غير متوقعة', 'لحظة النسخ', 'ملف مفقود من الدلو', 'حجم مختلف']) expect(d, s).toContain(s);
  });
  it('backup.yml يشغّل السكربت نفسه، وrestore-drill.yml يفحص R2 يوميًا ويستعيد كاملًا ما دام التشفير متماثلًا', () => {
    const b = read('.github/workflows/backup.yml');
    expect(b).toContain('run: bash scripts/ops/backup.sh');
    for (const s of ['BACKUP_PUBLIC_KEY', 'R2_ACCOUNT_ID', 'R2_BUCKET']) expect(b).toContain(s);
    const r = read('.github/workflows/restore-drill.yml');
    expect(r).toContain('run: node scripts/ops/backup-check.mjs --max-hours=36');
    expect(r).toContain('run: bash scripts/ops/restore-drill.sh "$DIR"');
    expect(r).not.toMatch(/pg_restore reported errors/);   // التمرين القديم كان يتجاهل الأخطاء
  });
  it('RUNBOOK يعلن RPO وRTO وقفل الاحتياط بأوامر wrangler الصحيحة، ويشترط تمرينًا ناجحًا قبل الدفعة', () => {
    const rb = read('RUNBOOK.md');
    expect(rb).toContain('RPO أربع وعشرون ساعة');
    expect(rb).toContain('npx wrangler r2 bucket lock add mi-backups --name daily-30d --prefix daily/ --retention-days 30');
    expect(rb).toContain('لا تُستقبل بيانات دفعة قبل تمرين ناجح.');
    expect(read('docs/SECRETS.md')).toContain('`BACKUP_PUBLIC_KEY`');
  });
});

describe('نسخ الدلو الخاص بمفتاح Supabase السري الجديد أو القديم', () => {
  // المفاتيح القديمة تتقاعد أوائل 2027 (إشعار لوحة Supabase، 14 نوفمبر)، والسري الجديد ليس JWT فيُرسل في apikey وحده
  it('sb_secret_ في apikey وحده، وservice_role القديم في الاثنين، والمفتاح العام مرفوض', () => {
    expect(authHeaders('sb_secret_abc')).toEqual({ apikey: 'sb_secret_abc', 'Content-Type': 'application/json' });
    expect(authHeaders('eyJhbGciOi.x.y')).toEqual({ apikey: 'eyJhbGciOi.x.y', Authorization: 'Bearer eyJhbGciOi.x.y', 'Content-Type': 'application/json' });
    expect(() => authHeaders('sb_publishable_abc')).toThrow(/publishable/);
    expect(() => authHeaders('')).toThrow(/required/);
  });
  it('السكربت الحقيقي يرسل الترويسة الصحيحة لخادم تخزين محلي، ويعمل من مسار فيه مسافة وحروف عربية', async () => {
    const seen = [];
    const server = createServer((req, res) => {
      seen.push({ url: req.url, apikey: req.headers.apikey, authorization: req.headers.authorization });
      res.setHeader('Content-Type', 'application/json');
      if (req.url.startsWith('/storage/v1/object/list/')) return res.end(req.headers.apikey ? '[{"id":"1","name":"cv.pdf","metadata":{"size":3}}]' : '[]');
      res.setHeader('Content-Type', 'application/pdf');
      return res.end('pdf');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = mkdtempSync(join(tmpdir(), 'mi-storage-'));
    const dir = join(base, 'مسار فيه مسافة');
    spawnSync('mkdir', ['-p', dir]);
    writeFileSync(join(dir, 'bs.mjs'), read('scripts/db/backup-storage.mjs'));
    try {
      const run = (k) => promisify(execFile)('node', [join(dir, 'bs.mjs'), join(base, 'out'), 'leaders-private'], { env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, SUPABASE_SERVICE_ROLE_KEY: k } });
      const r = await run('sb_secret_test');
      expect(r.stdout).toContain('1 files');
      expect(readFileSync(join(base, 'out', 'cv.pdf'), 'utf8')).toBe('pdf');
      expect(seen.every((x) => x.apikey === 'sb_secret_test' && x.authorization === undefined)).toBe(true);
      seen.length = 0;
      await run('eyJlegacy.jwt.sig');
      expect(seen.every((x) => x.authorization === 'Bearer eyJlegacy.jwt.sig')).toBe(true);
    } finally {
      server.close();
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe('تجميد SSPDF (D13)', () => {
  const SQL = read('supabase/migrations/20261107110000_sspdf_freeze.sql');
  it('الترحيل مؤجل بقرار في بوابة النشر، والجرد قراءة فقط ويكشف الأعمدة الشخصية', () => {
    expect(gateOf(SQL)).toMatchObject({ gate: 'deferred' });
    for (const q of Object.values(QUERIES)) expect(q.trim()).toMatch(/^select\b/i);
    expect(['email', 'phone', 'display_name', 'created_at'].filter((c) => PII.test(c))).toEqual(['email', 'phone', 'display_name']);
    const md = render({ tables: [{ table_name: 'projects', rows: 2, columns: ['id', 'email'] }], activity: [{ table_name: 'projects', last: '2026-01-02 10:00' }], function_grants: [{ function: 'bootstrap_admin', grantee: 'authenticated' }] });
    expect(md).toContain('| projects | 2 | email | 2026-01-02 |');
    expect(md).toContain('| bootstrap_admin() | authenticated | EXECUTE |');
  });
  it('يسحب صلاحيات anon وauthenticated عن المخطط وجداوله ودواله، ولا يفعل شيئًا بلا مخطط، وإعادته آمنة', async () => {
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema leaders; create table leaders.schema_migrations (name text primary key);`);
    await db.exec(SQL);   // بلا مخطط sspdf
    await db.exec(`create schema sspdf; create table sspdf.projects (id int, email text);
      create function sspdf.bootstrap_admin(p int) returns void language sql as 'select';
      grant usage on schema sspdf to anon, authenticated; grant select, insert on sspdf.projects to anon, authenticated;
      grant execute on function sspdf.bootstrap_admin(int) to authenticated;`);
    await db.exec(SQL);
    await db.exec(SQL);
    const { rows: [r] } = await db.query(`select has_schema_privilege('authenticated', 'sspdf', 'usage') s,
      has_table_privilege('anon', 'sspdf.projects', 'select') t, has_function_privilege('authenticated', 'sspdf.bootstrap_admin(int)', 'execute') f,
      has_function_privilege('anon', 'sspdf.bootstrap_admin(int)', 'execute') p, (select count(*)::int from leaders.schema_migrations) n`);
    expect(r).toEqual({ s: false, t: false, f: false, p: false, n: 1 });
  });
  it('SSPDF مجمّدة في README وRUNBOOK، وخطواتها في SSPDF/FROZEN.md', () => {
    expect(read('README.md')).toContain('مجمّدة بقرار D13');
    expect(read('RUNBOOK.md')).toContain('**المنصات الأربع**');
    const f = read('SSPDF/FROZEN.md');
    for (const s of ['sspdf-inventory.mjs', 'BACKUP_PREFIX=archive', 'Exposed schemas', '20261107110000_sspdf_freeze']) expect(f).toContain(s);
  });
});

describe('إلغاء تجميد SSPDF (قرار المالك 2026-11-29 «فصل لا تجميد»)', () => {
  const FREEZE = read('supabase/migrations/20261107110000_sspdf_freeze.sql');
  const SQL = read('supabase/migrations/20261130140000_sspdf_unfreeze.sql');
  it('يعيد لـ authenticated ما سحبه التجميد ولا يمنح anon ولا public، ويبقي RLS، وإعادته آمنة', async () => {
    expect(gateOf(SQL)).toMatchObject({ gate: 'tolerant' });
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema leaders; create table leaders.schema_migrations (name text primary key);`);
    await db.exec(SQL);   // بلا مخطط sspdf
    await db.exec(`create schema sspdf; create table sspdf.projects (id serial, email text); alter table sspdf.projects enable row level security;
      create function sspdf.bootstrap_admin(p int) returns void language sql as 'select';
      create function sspdf.helper() returns void language sql as 'select';`);
    await db.exec(FREEZE);
    await db.exec(SQL);
    await db.exec(SQL);
    await db.exec(`create table sspdf.later (id int);`);
    const { rows: [r] } = await db.query(`select has_schema_privilege('authenticated', 'sspdf', 'usage') s,
      has_table_privilege('authenticated', 'sspdf.projects', 'select,insert,update,delete') t,
      has_table_privilege('authenticated', 'sspdf.projects', 'truncate') tr,
      has_sequence_privilege('authenticated', 'sspdf.projects_id_seq', 'usage') q,
      has_function_privilege('authenticated', 'sspdf.bootstrap_admin(int)', 'execute') f,
      has_table_privilege('authenticated', 'sspdf.later', 'select') d,
      has_schema_privilege('anon', 'sspdf', 'usage') a, has_table_privilege('anon', 'sspdf.projects', 'select') at,
      has_function_privilege('anon', 'sspdf.bootstrap_admin(int)', 'execute') af,
      has_function_privilege('authenticated', 'sspdf.helper()', 'execute') h,
      (select relrowsecurity from pg_class where oid = 'sspdf.projects'::regclass) rls,
      (select count(*)::int from leaders.schema_migrations) n`);
    expect(r).toEqual({ s: true, t: true, tr: false, q: true, f: true, d: true, a: false, at: false, af: false, h: false, rls: true, n: 2 });
  });
  for (const [name, ddl] of [
    ['جدول بلا RLS', 'create table sspdf.open (id int);'],
    ['عرض بلا security_invoker', 'create view sspdf.v as select 1 x;'],
    ['عرض مادي', 'create materialized view sspdf.m as select 1 x;'],
    ['سياسة مفتوحة', 'create table sspdf.t (id int); alter table sspdf.t enable row level security; create policy p on sspdf.t using (true);'],
  ]) it(`يفشل قبل أي منح عند ${name}`, async () => {
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema leaders; create table leaders.schema_migrations (name text primary key);
      create schema sspdf; ${ddl}`);
    await db.exec(FREEZE);
    await expect(db.exec(SQL)).rejects.toThrow(/sspdf\./);
    const { rows: [r] } = await db.query(`select has_schema_privilege('authenticated', 'sspdf', 'usage') s`);
    expect(r.s).toBe(false);
  });
  it('FROZEN.md يذكر الإلغاء والخطة بلا مسار محلي', () => {
    const f = read('SSPDF/FROZEN.md');
    for (const s of ['2026-11-29', 'فصل لا تجميد', 'docs/ops/2026-11-29-فصل-sspdf-v1.md', '20261130140000_sspdf_unfreeze']) expect(f).toContain(s);
    expect(read('docs/ops/2026-11-29-فصل-sspdf-v1.md')).not.toMatch(/\/tmp\/|\/home\//);
  });
});

// تدقيق 2026-11-14 (F1): في مستودع عام أدوات السير يحمّلها أي حساب، فالنسخة لا تُنشر هناك
describe('النسخة لا تُنشر أداةَ سير في مستودع عام', () => {
  it('خطوة الرفع وتمرين الاستعادة منها مشروطان بأن المستودع ليس عامًّا', () => {
    const b = read('.github/workflows/backup.yml');
    const step = b.slice(b.indexOf('actions/upload-artifact'));
    expect(step.slice(0, 300)).toContain("github.repository_visibility != 'public'");
    expect(read('.github/workflows/restore-drill.yml')).toMatch(/schedule == '17 3 2 \* \*'\) && github\.repository_visibility != 'public'/);
  });
});
