// تحديث ملفات الإصدار السابق في وظيفة deploy بدل الرفض (ش2، RUNBOOK §1): نطاق التغيير، ونتيجة الدفع، وتصنيف الفحص
// (drift للإصدار المرقّى، وproblems لاتساق المجلد)، وموضع الخطوات في ci.yml.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { check, verdict } from './retain-assets.mjs';
import { COMMIT_MESSAGE, parseRaw, patchProblems, porcelainPaths, pushOutcome, scopeProblems } from './release-refresh.mjs';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('نطاق التحديث الآلي', () => {
  const own = { leaders: ['index-B.js', 'Lab-B.js'], admin: ['index-Z.js'] };
  it('يقبل ملفات المجلد وقائمته ونسخ الناتج التي لا يبنيها المصدر', () => {
    expect(scopeProblems(['releases/leaders/retained.json', 'releases/admin/assets/x.js', 'leaders/assets/Old-A.js', 'admin/assets/Old-Q.js'], { own })).toEqual([]);
  });
  it('يرفض index.html وversion.json وقطع البناء نفسه والمجلدات الفرعية والمصدر', () => {
    const bad = ['leaders/index.html', 'leaders/version.json', 'leaders/assets/index-B.js', 'admin/assets/index-Z.js', 'leaders/assets/sub/x.js',
      'src/x.js', 'releases/leaders/other.json', 'releases/leaders/assets/sub/y.js', 'leaders-app/src/main.jsx', 'scripts/ops/x.mjs'];
    expect(scopeProblems(bad, { own })).toEqual(bad);
  });
  it('مسارات git status -z بما فيها إعادة التسمية', () => {
    expect(porcelainPaths(' M releases/leaders/retained.json\0?? leaders/assets/a.js\0 D admin/assets/b.js\0R  new.js\0old.js\0')).toEqual([
      'releases/leaders/retained.json', 'leaders/assets/a.js', 'admin/assets/b.js', 'new.js', 'old.js',
    ]);
    expect(porcelainPaths('')).toEqual([]);
  });
});

describe('التحقق من إيداع التحديث في deploy بلا ثقة بمنتجه', () => {
  const Z = '0'.repeat(40);
  const rel = { 'leaders/assets/Ghost-X.js': 'a'.repeat(40), 'admin/assets/Old-Q.js': 'b'.repeat(40) };
  const releaseBlob = (p) => rel[p] || '';
  const retainedBefore = { leaders: { 'Old-L.js': '2026-11-01' }, admin: {} };
  const e = (status, path, blob = Z, mode = status === 'D' ? '000000' : '100644') => ({ status, path, blob, mode });
  it('parseRaw يقرأ git diff --raw -z', () => {
    const raw = `:000000 100644 ${Z} ${'a'.repeat(40)} A\0leaders/assets/Ghost-X.js\0:100644 000000 ${'c'.repeat(40)} ${Z} D\0releases/leaders/assets/Old-L.js\0`;
    expect(parseRaw(raw)).toEqual([
      { mode: '100644', blob: 'a'.repeat(40), status: 'A', path: 'leaders/assets/Ghost-X.js' },
      { mode: '000000', blob: Z, status: 'D', path: 'releases/leaders/assets/Old-L.js' },
    ]);
    expect(parseRaw('')).toEqual([]);
  });
  it('يقبل نسخ release بالبايت، والقائمة، وحذف نسخة منتهية من المجلد والناتج معًا', () => {
    expect(patchProblems({ releaseBlob, retainedBefore, entries: [
      e('A', 'leaders/assets/Ghost-X.js', 'a'.repeat(40)), e('A', 'releases/leaders/assets/Ghost-X.js', 'a'.repeat(40)),
      e('A', 'admin/assets/Old-Q.js', 'b'.repeat(40)), e('M', 'releases/leaders/retained.json'), e('A', 'releases/admin/retained.json'),
      e('D', 'releases/leaders/assets/Old-L.js'), e('D', 'leaders/assets/Old-L.js'),
    ] })).toEqual([]);
  });
  it('يرفض محتوى لا يطابق release، وملفًا ليس في release، وتعديلًا، وتنفيذيًا، وحذف قطعة بناء، وأي مسار آخر', () => {
    const bad = [
      e('A', 'leaders/assets/Ghost-X.js', 'f'.repeat(40)), e('A', 'leaders/assets/Evil.js', 'a'.repeat(40)),
      e('M', 'leaders/assets/Ghost-X.js', 'a'.repeat(40)), e('A', 'admin/assets/Old-Q.js', 'b'.repeat(40), '100755'),
      e('D', 'leaders/assets/index-B.js'), e('D', 'leaders/assets/Old-L.js'), e('M', 'leaders/index.html'),
      e('A', 'scripts/ops/x.mjs'), e('M', 'releases/leaders/retained.json', Z, '120000'), e('T', 'releases/admin/retained.json'),
    ];
    expect(patchProblems({ releaseBlob, retainedBefore, entries: bad })).toEqual(bad.map((x) => `${x.status} ${x.path}`));
  });
});

describe('نتيجة الدفع إلى main', () => {
  it('pushed وsuperseded وrefused وalready', () => {
    expect(pushOutcome({ pushed: true, remoteMain: 'x', base: 'b' })).toBe('pushed');
    expect(pushOutcome({ pushed: false, remoteMain: 'n', base: 'b' })).toBe('superseded');
    expect(pushOutcome({ pushed: false, remoteMain: 'b', base: 'b' })).toBe('refused');
    expect(pushOutcome({ pushed: false, remoteMain: '', base: 'b' })).toBe('refused');
    expect(pushOutcome({ pushed: false, remoteMain: 'm2', base: 'b', remoteRefreshedFrom: 'b' })).toBe('already');
    expect(pushOutcome({ pushed: false, remoteMain: 'm2', base: 'b', remoteRefreshedFrom: 'other' })).toBe('superseded');
  });
});

describe('تصنيف الفحص: drift للإصدار المرقّى، وproblems للمجلد', () => {
  it('الحكم: drift خطأ افتراضًا وتحذير بـ warn، وproblems خطأ دائمًا', () => {
    expect(verdict({ problems: [], drift: ['a'] })).toEqual({ ok: false, errors: ['a'], warnings: [] });
    expect(verdict({ problems: [], drift: ['a'] }, 'warn')).toEqual({ ok: true, errors: [], warnings: ['a'] });
    expect(verdict({ problems: ['s'], drift: ['a'] }, 'warn')).toEqual({ ok: false, errors: ['s'], warnings: ['a'] });
    expect(verdict({ problems: ['s'], drift: [] }, 'error')).toMatchObject({ ok: false, errors: ['s'] });
    expect(verdict({ problems: [], drift: [] }, 'warn').ok).toBe(true);
  });

  // إصدار مرقّى مصطنع: إيداع معلّق بلا فرع (كائنات git وحدها، لا تمس الشجرة ولا المراجع) يقدّم ملفًا غائبًا عن الناتج
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const g = (args, input) => execFileSync('git', args, { cwd: root, env, input, encoding: 'utf8' }).trim();
  const fakeRelease = () => {
    const blob = g(['hash-object', '-w', '--stdin'], 'ghost\n');
    const assets = g(['mktree'], `100644 blob ${blob}\tGhost-X.js\n`);
    const leaders = g(['mktree'], `040000 tree ${assets}\tassets\n`);
    const top = g(['mktree'], `040000 tree ${leaders}\tleaders\n`);
    return g(['commit-tree', top, '-m', 'fake release']);
  };

  it('ملف يقدّمه الإصدار المرقّى وغاب عن الناتج في drift لا في problems', () => {
    const ref = fakeRelease();
    const res = check({ ref, today: '2026-12-06' });
    expect(res.drift).toEqual([`leaders/assets/Ghost-X.js: يقدّمه الإصدار المرقّى (${ref}) وغاب عن الناتج الجديد`]);
    expect(res.problems).toEqual([]);
  });
  it('السطر: صارم افتراضًا، وRETAIN_DRIFT=warn يمرر الغائب من الإصدار المرقّى وحده', () => {
    const ref = fakeRelease();
    const cli = (extra) => {
      try { execFileSync('node', ['scripts/ops/retain-assets.mjs', 'check', `--ref=${ref}`], { cwd: root, env: { ...process.env, ...extra }, stdio: 'pipe' }); return 0; } catch (e) { return e.status; }
    };
    expect(cli({ RETAIN_DRIFT: '' })).toBe(1);
    expect(cli({ RETAIN_DRIFT: 'error' })).toBe(1);
    expect(cli({ RETAIN_DRIFT: 'warn' })).toBe(0);
  });
  it('بـ warn يكتب drift=true في GITHUB_OUTPUT (تقرؤه refresh-retained)، ولا ::error:: للغائب وحده', () => {
    const ref = fakeRelease();
    const dir = mkdtempSync(join(tmpdir(), 'rr-out-'));
    const out = join(dir, 'out');
    writeFileSync(out, '');
    const log = execFileSync('node', ['scripts/ops/retain-assets.mjs', 'check', `--ref=${ref}`], { cwd: root, env: { ...process.env, RETAIN_DRIFT: 'warn', GITHUB_OUTPUT: out }, encoding: 'utf8' });
    expect(readFileSync(out, 'utf8')).toBe('drift=true\n');
    expect(log).not.toMatch(/::error::/);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('ملفات السير: التحديث في وظيفة بلا أسرار، والتحقق والدفع في deploy', () => {
  const ci = yaml.load(read('.github/workflows/ci.yml'));
  const web = ci.jobs.web.steps;
  const deploy = ci.jobs.deploy.steps;
  const rr = ci.jobs['refresh-retained'];
  const idx = (pred) => deploy.findIndex(pred);
  const byRun = (re) => idx((s) => re.test(s.run || ''));
  const byName = (n) => idx((s) => s.name === n);

  it('web: الأمر بنصه (مطابقة التحقق المحلي)، والغائب من الإصدار المرقّى تحذير على main وحده', () => {
    const s = web.find((x) => x.name === 'Previous release files are kept');
    expect(s.run).toBe('node scripts/ops/retain-assets.mjs check');
    expect(s.env.RETAIN_DRIFT).toBe("${{ github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && 'warn' || 'error' }}");
  });
  it('refresh-retained: قراءة وحدها، بلا بيئة ولا أسرار، والاعتماديات والبناء بشرط drift، والحزمة أثرًا', () => {
    expect(rr.permissions).toEqual({ contents: 'read' });
    expect(rr.environment).toBeUndefined();
    expect(rr.env).toBeUndefined();
    expect(JSON.stringify(rr)).not.toMatch(/secrets\./);
    expect(rr.outputs.stale).toBe('${{ steps.probe.outputs.drift }}');
    const st = rr.steps;
    const probe = st.findIndex((s) => s.id === 'probe');
    expect(st[probe].run).toBe('node scripts/ops/retain-assets.mjs check');
    expect(st[probe].env.RETAIN_DRIFT).toBe('warn');
    const deps = st.findIndex((s) => s.uses === './.github/actions/node-deps');
    const prep = st.findIndex((s) => /release-refresh\.mjs prepare "\$GITHUB_SHA" "\$RUNNER_TEMP\/refresh\.bundle"/.test(s.run || ''));
    const up = st.findIndex((s) => /^actions\/upload-artifact@/.test(s.uses || ''));
    expect([probe, deps, prep, up].every((i, k, a) => i > -1 && (k === 0 || i > a[k - 1]))).toBe(true);
    for (const i of [deps, prep, up]) expect(st[i].if).toBe("steps.probe.outputs.drift == 'true'");
    expect(st[up].with.name).toBe('release-refresh-${{ github.sha }}');
  });
  it('deploy: لا اعتماديات ولا بناء، والتحديث بالتحقق من الحزمة، ثم الفحص الصارم، بالترتيب قبل الدوال والترقية', () => {
    expect(idx((s) => s.uses === './.github/actions/node-deps')).toBe(-1);
    expect(deploy.some((s) => /npm (ci|run|i )|vite/.test(s.run || '') && !/npm i -g supabase/.test(s.run || ''))).toBe(false);
    const dl = idx((s) => /^actions\/download-artifact@/.test(s.uses || ''));
    expect(deploy[dl].with.name).toBe('release-refresh-${{ github.sha }}');
    expect(deploy[dl].if).toBe("needs.refresh-retained.outputs.stale == 'true'");
    const refresh = deploy[byName('Refresh the previous release files on main')];
    expect(refresh.id).toBe('refresh');
    expect(refresh.if).toBe("needs.refresh-retained.outputs.stale == 'true'");
    expect(refresh.run).toBe('node scripts/ops/release-refresh.mjs apply "$GITHUB_SHA" "$RUNNER_TEMP/refresh/refresh.bundle"');
    const retain = deploy[byName('Previous release files are kept')];
    expect(retain.run).toBe('node scripts/ops/retain-assets.mjs check');
    expect(retain.env?.RETAIN_DRIFT).toBeUndefined();
    const order = [
      byRun(/release-direction\.mjs "\$GITHUB_SHA"/), byRun(/deferred-deploy\.mjs clear/), dl, byName('Refresh the previous release files on main'),
      byName('Previous release files are kept'), byName('Functions changed since the last release?'), byRun(/supabase functions deploy/),
      byName('Promote to release (Cloudflare Pages production branch)'),
    ];
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('الترقية لـ M′ إن وُجد وإلا GITHUB_SHA، والتحقق بعدها مباشرة، والصلاحية للكتابة', () => {
    const p = byName('Promote to release (Cloudflare Pages production branch)');
    expect(deploy[p].env.TARGET).toBe('${{ steps.refresh.outputs.sha || github.sha }}');
    expect(deploy[p].run).toBe('git push --force origin "$TARGET:refs/heads/release"');
    expect(byRun(/verify-live\.mjs --wait=900/)).toBe(p + 1);
    expect(ci.jobs.deploy.permissions.contents).toBe('write');
  });
  it('السكربت: prepare يبني قبل التحديث وبعده ويفحص صارمًا ولا يدفع؛ apply يتحقق ثم يفحص ثم يدفع بلا --force ثم الاتجاه', () => {
    const src = read('scripts/ops/release-refresh.mjs');
    expect(src).not.toMatch(/push[^\n]*--force[^\n]*main/);
    expect(src).not.toMatch(/'--force'|'-f'/);
    const prep = src.slice(src.indexOf('export function prepare'), src.indexOf('export function apply'));
    const at = (s) => prep.indexOf(s);
    expect(at('build();')).toBeGreaterThan(-1);
    expect(at("retain-assets.mjs', 'update'")).toBeGreaterThan(at('build();'));
    expect(prep.indexOf('build();', at("retain-assets.mjs', 'update'"))).toBeGreaterThan(at("retain-assets.mjs', 'update'"));
    expect(at('strictCheck(')).toBeGreaterThan(prep.indexOf('build();', at("retain-assets.mjs', 'update'")));
    expect(prep).not.toMatch(/'push'/);
    expect(prep).toContain('Refreshed-From: ${base}');
    expect(prep).toContain('Release-Was: ${release}');
    expect(prep).toContain("'bundle', 'create'");
    const app = src.slice(src.indexOf('export function apply'));
    const ap = (s) => app.indexOf(s);
    expect(app).not.toMatch(/build\(\)|npm/);
    expect(ap('patchProblems(')).toBeGreaterThan(ap("'bundle', 'verify'"));
    expect(ap('strictCheck(')).toBeGreaterThan(ap('patchProblems('));
    expect(ap(':refs/heads/main`')).toBeGreaterThan(ap('strictCheck('));
    expect(ap("release-direction.mjs'")).toBeGreaterThan(ap(':refs/heads/main`'));
    expect(src).toContain('delete env.RETAIN_DRIFT');
    expect(src).toContain('user.name=github-actions[bot]');
    expect(COMMIT_MESSAGE).toMatch(/آلي/);
  });
});
