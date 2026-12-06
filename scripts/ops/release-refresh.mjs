#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════
// تحديث ملفات الإصدار السابق على main بدل رفض النشر (ش2، RUNBOOK §1)
// ════════════════════════════════════════════════════════════════
// طلبان أخضران A وB: يُدمج A ويُرقّى، ثم يُدمج B وقد بُني مجلده releases/ قبل ترقية A، فيغيب عن ناتجه ما يقدّمه A.
// كان deploy يرفض فلا يُنشر شيء بعد A حتى طلب «إعادة بناء» يدوي. هنا يُفعل ذلك آليًا بلا إضعاف للضمان، على وظيفتين،
// فلا تشغّل شفرة الاعتماديات (npm ci وvite) حيث أسرار الإنتاج وصلاحية الكتابة:
//
//   prepare <base> <bundle>   وظيفة refresh-retained: قراءة وحدها، بلا بيئة ولا أسرار
//     1. الشجرة نظيفة وHEAD هو الإيداع المطلوب نشره (M).
//     2. يُعاد بناء التطبيقين من مصدر M ويجب أن يطابق الناتج المودع في M تمامًا (لا نشر لشجرة لم تُبنَ من مصدر main).
//     3. retain-assets.mjs update من origin/release (ينسخ ملفات الإصدار المرقّى بالبايت من git)، ثم بناء ثانٍ، ثم check صارم.
//     4. التغيير ملفات محتفظ بها وحدها، ثم إيداع M′ ابن M باسم github-actions[bot] (Refreshed-From وRelease-Was)،
//        يُسلَّم حزمةَ git (bundle) أثرًا للوظيفة التالية. لا دفع هنا.
//
//   apply <base> <bundle>     وظيفة deploy: git ونصوص المستودع وحدها، لا node_modules ولا بناء
//     5. الحزمة إيداع واحد أبوه M ويحمل Refreshed-From: M. ويُتحقق من كل مسار تغيّر بلا ثقة بالوظيفة السابقة (patchProblems):
//        المضاف ملف assets/ يطابق بالبايت (blob) الملف نفسه في release، والمحذوف نسخة كانت في retained.json، والقائمة.
//     6. check صارم على M′، ثم دفع عادي بلا --force إلى main، فيبقى main = الإنتاج وrelease في تاريخ main.
//     7. اتجاه النشر يُفحص مرة ثانية على M′، ثم sha=<M′> إلى GITHUB_OUTPUT فتُرقّى هي.
// دفع GITHUB_TOKEN لا يشغّل سيرًا، وM′ لا يحتاج تشغيلًا: بناؤه هو بناء M المفحوص، وما أُضيف نسخ من release.
// لا يطبع أسرارًا: الدفع ببيانات الاعتماد التي حفظها actions/checkout في وظيفة deploy.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtListFile } from '../../shared/build/release-files.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const OUTS = ['leaders', 'admin'];
export const COMMIT_MESSAGE = 'النشر: تحديث ملفات الإصدار السابق من release (آلي)';
const BOT = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];

/**
 * المسارات المتغيرة خارج ما يجوز للتحديث أن يمسه، دالة خالصة.
 * own: { leaders: [...], admin: [...] } ما بناه المصدر نفسه في assets/ لكل تطبيق (قائمة البناء الأخير).
 */
export function scopeProblems(changedPaths, { own = {} } = {}) {
  const out = [];
  for (const p of changedPaths) {
    let m = p.match(/^releases\/(leaders|admin)\/(retained\.json|assets\/[^/]+)$/);
    if (m) continue;
    m = p.match(/^(leaders|admin)\/assets\/([^/]+)$/);
    if (m && !(own[m[1]] || []).includes(m[2])) continue;
    out.push(p);
  }
  return out;
}

/**
 * نتيجة الدفع إلى main: pushed، أو already (main يحمل تحديثًا آليًا سابقًا للإيداع نفسه: إعادة تشغيل بعد فشل لاحق)،
 * أو superseded (تحرّك main أثناء النشر)، أو refused (main لم يتحرك: حماية أو صلاحيات أو خلل عابر في الشبكة). remoteRefreshedFrom: Refreshed-From في رأس main
 */
export function pushOutcome({ pushed, remoteMain, base, remoteRefreshedFrom = '' }) {
  if (pushed) return 'pushed';
  if (remoteMain && remoteMain !== base && remoteRefreshedFrom === base) return 'already';
  if (remoteMain && remoteMain !== base) return 'superseded';
  return 'refused';
}

/** مسارات `git status --porcelain -z --untracked-files=all` (الاسم الجديد عند إعادة التسمية، والقديم معه) */
export function porcelainPaths(raw) {
  const parts = String(raw).split('\0').filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const code = parts[i].slice(0, 2);
    out.push(parts[i].slice(3));
    if (/[RC]/.test(code)) out.push(parts[++i]);
  }
  return out;
}

/** سطور `git diff --raw -z --no-abbrev --no-renames`: [{ mode, blob, status, path }] (mode وblob للطرف الجديد) */
export function parseRaw(raw) {
  const parts = String(raw).split('\0');
  const out = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = parts[i].match(/^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*$/);
    if (!m) continue;
    out.push({ mode: m[2], blob: m[4], status: m[5], path: parts[i + 1] });
  }
  return out;
}

/**
 * التحقق من إيداع التحديث في deploy بلا ثقة بمن أنتجه، دالة خالصة. entries: من parseRaw (M → M′).
 * releaseBlob(path): بصمة الملف في release أو ''. retainedBefore: { leaders: {...}, admin: {...} } قائمة M.
 * - releases/<app>/retained.json: تعديل أو إضافة (اتساقها مع المجلد والناتج يفحصه check الصارم بعد).
 * - <app>/assets/<n> وreleases/<app>/assets/<n>: إضافة ملف عادي يطابق بالبايت release:<app>/assets/<n>، أو حذف لاسم كان
 *   في retained.json، وحذفه من الناتج لا يجوز إلا مع حذفه من المجلد (نسخة لا قطعة بناء). ولا شيء سوى ذلك.
 */
export function patchProblems({ entries = [], releaseBlob = () => '', retainedBefore = {} }) {
  const out = [];
  const deleted = new Set(entries.filter((e) => e.status === 'D').map((e) => e.path));
  for (const e of entries) {
    if (/^releases\/(leaders|admin)\/retained\.json$/.test(e.path) && (e.status === 'M' || e.status === 'A') && e.mode === '100644') continue;
    const m = e.path.match(/^(releases\/)?(leaders|admin)\/assets\/([^/]+)$/);
    if (m) {
      const [, store, app, n] = m;
      if (e.status === 'A' && e.mode === '100644' && e.blob === releaseBlob(`${app}/assets/${n}`)) continue;
      if (e.status === 'D' && Object.prototype.hasOwnProperty.call(retainedBefore[app] || {}, n) && (store || deleted.has(`releases/${app}/assets/${n}`))) continue;
    }
    out.push(`${e.status} ${e.path}`);
  }
  return out;
}

// ── التشغيل ──
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, maxBuffer: 256 * 1024 * 1024, ...opts });
const git = (args, opts = {}) => sh('git', args, { encoding: 'utf8', ...opts }).trim();
const run = (cmd, args) => sh(cmd, args, { stdio: 'inherit' });
const MANUAL = 'المسار اليدوي: طلب صغير يعيد npm run leaders:build && npm run admin:build && node scripts/ops/retain-assets.mjs update ثم البناء ثم check (RUNBOOK §1)';

class Stop extends Error {}
const stop = (msg) => { throw new Stop(msg); };

function build() {
  run('npm', ['run', 'leaders:build']);
  run('npm', ['run', 'admin:build']);
}
function changed(...paths) {
  return porcelainPaths(sh('git', ['status', '--porcelain', '-z', '--untracked-files=all', ...(paths.length ? ['--', ...paths] : [])], { encoding: 'utf8' }));
}
function ownLists() {
  const own = {};
  for (const out of OUTS) {
    const f = builtListFile(join(ROOT, 'releases', out));
    if (!existsSync(f)) stop(`لا قائمة لآخر بناء ${out} (${f})`);
    own[out] = JSON.parse(readFileSync(f, 'utf8')).own || [];
  }
  return own;
}
function strictCheck(failMsg) {
  const env = { ...process.env };
  delete env.RETAIN_DRIFT;
  try { sh('node', ['scripts/ops/retain-assets.mjs', 'check'], { stdio: 'inherit', env }); } catch { stop(failMsg); }
}
function preflight(base) {
  if (!base) stop('الاستدعاء: node scripts/ops/release-refresh.mjs prepare|apply <base-sha> <bundle>');
  const head = git(['rev-parse', 'HEAD']);
  if (head !== git(['rev-parse', `${base}^{commit}`])) stop(`HEAD (${head}) ليس ${base}: لا تحديث`);
  if (changed().length) stop('الشجرة غير نظيفة قبل التحديث: لا تحديث ولا نشر');
}
function fetchRelease() {
  git(['fetch', '--no-tags', '--depth=1', 'origin', '+refs/heads/release:refs/remotes/origin/release']);
  return git(['rev-parse', 'origin/release']);
}

/** وظيفة refresh-retained (بلا أسرار ولا صلاحية كتابة): يبني ويحدّث ويودع محليًا، ويكتب الإيداع حزمة git في bundle */
export function prepare(base, bundle) {
  preflight(base);
  if (!bundle) stop('الاستدعاء: node scripts/ops/release-refresh.mjs prepare <base-sha> <bundle>');

  console.log('::group::بناء التطبيقين من مصدر main ومطابقته للمودع');
  build();
  console.log('::endgroup::');
  const drift = changed('leaders', 'admin', 'releases');
  if (drift.length) stop(`main's committed build does not match its source (${drift.slice(0, 5).join('، ')}): المبني المودع لا يطابق مصدره، فلا شيء يُنشر. ${MANUAL}`);

  console.log('::group::تحديث releases/ من release وإعادة البناء');
  run('node', ['scripts/ops/retain-assets.mjs', 'update']);
  build();
  console.log('::endgroup::');
  // الفحص الصارم: لا RETAIN_DRIFT هنا
  strictCheck(`الفحص الصارم ما زال يفشل بعد التحديث: ليس سببه ترقية إصدار بعد الطلب. لا نشر. ${MANUAL}`);

  const paths = changed();
  if (!paths.length) stop('لا تغيير بعد التحديث والفحص الأول وجد غائبًا: سبب لا يصلحه التحديث. لا نشر.');
  const bad = scopeProblems(paths, { own: ownLists() });
  if (bad.length) stop(`التحديث مسّ ما ليس ملفات محتفظًا بها (${bad.slice(0, 5).join('، ')}): لا نشر. ${MANUAL}`);

  const release = git(['rev-parse', 'origin/release']);
  run('git', ['add', '-A', '--', 'leaders', 'admin', 'releases']);
  run('git', [...BOT, 'commit', '-q', '-m', COMMIT_MESSAGE, '-m', `Refreshed-From: ${base}\nRelease-Was: ${release}`]);
  const next = git(['rev-parse', 'HEAD']);
  run('git', ['bundle', 'create', bundle, `${base}..HEAD`]);
  console.log(`::notice::إيداع محلي ${next} فوق ${base}: ${paths.length} مسارًا من ملفات الإصدار السابق (release عند ${release}). يتحقق منه deploy ثم يدفعه`);
  return next;
}

/** وظيفة deploy: يتحقق من الحزمة بلا ثقة بمن أنتجها، ثم يدفعها إلى main ويكتب sha */
export function apply(base, bundle) {
  preflight(base);
  if (!bundle || !existsSync(bundle)) stop(`لا حزمة تحديث (${bundle || 'بلا مسار'}): لا نشر`);
  run('git', ['bundle', 'verify', '-q', bundle]);
  git(['fetch', '--no-tags', bundle, 'HEAD']);
  const next = git(['rev-parse', 'FETCH_HEAD^{commit}']);
  const parents = git(['rev-list', '--parents', '-n', '1', next]).split(' ').slice(1);
  if (parents.length !== 1 || parents[0] !== git(['rev-parse', `${base}^{commit}`])) stop(`الحزمة ليست إيداعًا واحدًا أبوه ${base} (${parents.join(' ')}): لا نشر`);
  const msg = git(['log', '-1', '--format=%B', next]);
  if ((msg.match(/^Refreshed-From: (\S+)$/m) || [])[1] !== base) stop(`الإيداع ${next} لا يحمل Refreshed-From: ${base}: لا نشر`);

  const release = fetchRelease();
  const entries = parseRaw(sh('git', ['diff', '--raw', '-z', '--no-abbrev', '--no-renames', base, next], { encoding: 'utf8' }));
  const retainedBefore = {};
  for (const out of OUTS) {
    try { retainedBefore[out] = JSON.parse(git(['show', `${base}:releases/${out}/retained.json`], { stdio: ['ignore', 'pipe', 'ignore'] })); } catch { retainedBefore[out] = {}; }
  }
  const releaseBlob = (p) => { try { return git(['rev-parse', '--verify', '--quiet', `${release}:${p}`], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
  const bad = patchProblems({ entries, releaseBlob, retainedBefore });
  if (!entries.length) stop(`الإيداع ${next} لا يغيّر شيئًا: لا نشر`);
  if (bad.length) stop(`الإيداع ${next} يمس ما ليس نسخة من release (${bad.slice(0, 5).join('، ')}): لا نشر. ${MANUAL}`);

  git(['checkout', '-q', '--detach', next]);
  strictCheck(`الفحص الصارم يفشل على ${next}: لا دفع ولا نشر. ${MANUAL}`);
  console.log(`::notice::إيداع آلي ${next} فوق ${base}: ${entries.length} مسارًا، كلها من release عند ${release}`);

  let pushed = true;
  try { run('git', ['push', 'origin', `${next}:refs/heads/main`]); } catch { pushed = false; }
  if (!pushed) {
    let remoteMain = '';
    let remoteRefreshedFrom = '';
    try {
      git(['fetch', '--no-tags', '--depth=1', 'origin', 'refs/heads/main']);
      remoteMain = git(['rev-parse', 'FETCH_HEAD']);
      remoteRefreshedFrom = (git(['log', '-1', '--format=%B', 'FETCH_HEAD']).match(/^Refreshed-From: (\S+)$/m) || [])[1] || '';
    } catch { /* يُعامل فشلًا */ }
    const outcome = pushOutcome({ pushed, remoteMain, base, remoteRefreshedFrom });
    if (outcome === 'already') stop(`main already holds the refresh of ${base} at ${remoteMain} (محاولة سابقة دفعته ثم فشل ما بعده). لم يُنشر شيء هنا: انشره بسير النشر الموحد (deploy-leaders-api.yml) عند ${remoteMain}، أو ينشره الدمج التالي.`);
    if (outcome === 'superseded') stop(`main moved to ${remoteMain} during the deploy: دُمج إيداع أثناء النشر. لم يُنشر شيء، والتشغيل الأحدث ينشر (وهو يحمل تغيير هذا الإيداع). لا إجراء.`);
    stop(`push failed: تعذّر الدفع إلى main وهو لم يتحرك. لم يُنشر شيء. أعد تشغيل الوظائف الفاشلة؛ فإن تكرر فالسبب حماية الفرع أو الصلاحيات: أضف GitHub Actions إلى قائمة التجاوز (RUNBOOK §1 «حماية main») أو اسلك ${MANUAL}`);
  }

  // اتجاه النشر مرة ثانية على M′ وقد صار على GitHub
  try { run('node', ['scripts/ops/release-direction.mjs', next]); } catch { stop(`اتجاه النشر مرفوض للإيداع الآلي ${next}: لا نشر`); }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `sha=${next}\n`);
  return next;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, base, bundle] = process.argv.slice(2);
  try {
    if (cmd === 'prepare') prepare(base, bundle);
    else if (cmd === 'apply') apply(base, bundle);
    else stop('الاستدعاء: node scripts/ops/release-refresh.mjs prepare|apply <base-sha> <bundle>');
  } catch (e) {
    console.log(`::error::${e instanceof Stop ? e.message : `release-refresh: ${e.message}`}`);
    process.exit(1);
  }
}
