// ما يملكه المخطِّط (منتج في مستودع آخر على القاعدة نفسها) وما نملكه: القاعدة هنا وحدها، ويقرؤها فحص اللقطة
// (snapshot-diff.mjs) وفحص RLS (rls-audit.mjs) وفحص الصلاحيات (definer-privileges.mjs).
//
// الملكية: جدول أو عرض أو تسلسل أو دالة في المخطط public واسمه يبدأ بـ planner_ حرفًا. والعمود والقيد والفهرس والسياسة والمنحة
// والمحفز بالجدول الذي تقع عليه، إلا اثنين يبقيان لنا فيُفشلان الفحص إن تغيّرا:
//   - محفز على جدول planner_* ينفذ دالة من public أو leaders ليست planner_*: هذه حراسنا (eco_planner_*)، وسقوطها يخصنا.
//   - مفتاح خارجي من جدول planner_* إلى جدول ليس planner_* ولا في auth: يضع قيدًا ومحفزات داخلية على جدولنا.
// وما لا يُعرف صاحبه من نصه يُعد لنا: الشك يُفشل ولا يُخفي.
export const PLANNER_PREFIX = 'planner_';

/** كائن للمخطِّط بمخططه واسمه (اسم الدالة قد يحمل معاملاتها) */
export const isPlanner = (schema, name) => schema === 'public' && String(name).startsWith(PLANNER_PREFIX);
/** الشرط نفسه في SQL */
export const plannerSql = (schema, name) => `(${schema} = 'public' and starts_with(${name}::text, '${PLANNER_PREFIX}'))`;

// ── ملكية كتل اللقطة ──
const IDENT = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*)`;
const QNAME = String.raw`(?:${IDENT}\.)?${IDENT}`;
const unquote = (s) => (s.startsWith('"') ? s.slice(1, -1).replace(/""/g, '"') : s);
// الاسم بلا مخطط في نص pg_get_*def ظاهر في مسار البحث، أي public
function split(q) {
  const m = q.match(new RegExp(`^(?:(${IDENT})\\.)?(${IDENT})$`));
  return m ? { schema: m[1] ? unquote(m[1]) : 'public', name: unquote(m[2]) } : null;
}
const owned = (q) => { const x = q && split(q); return !!x && isPlanner(x.schema, x.name); };

const FN_BLOCK = new RegExp(`^CREATE OR REPLACE FUNCTION (${QNAME})\\(`);
const TRIGGER_BLOCK = new RegExp(`^CREATE (?:OR REPLACE |CONSTRAINT )*TRIGGER (${IDENT}) (?:BEFORE|AFTER|INSTEAD OF) [\\s\\S]*? ON (${QNAME}) [\\s\\S]*EXECUTE FUNCTION (${QNAME})\\(`);
const TRIGGER_STATE = new RegExp(`^alter table (${QNAME}) (?:disable|enable replica|enable always) trigger (${IDENT});$`);
const FK_BLOCK = new RegExp(`^do \\$\\$ begin\\n {2}alter table (${QNAME}) add constraint ${IDENT} FOREIGN KEY \\([^)]*\\) REFERENCES (${QNAME})\\(`);
const POLICY_BLOCK = new RegExp(`^do \\$\\$ begin\\n {2}create policy ${IDENT} on (${QNAME}) as `);
// أول كتلة من كل نوع باقٍ: اسم صاحبها في سطرها الأول
const SIMPLE = [
  `create sequence if not exists (${QNAME}) as `,
  `create table if not exists (${QNAME}) \\(\\n`,
  `CREATE (?:UNIQUE )?INDEX IF NOT EXISTS ${IDENT} ON (?:ONLY )?(${QNAME}) USING `,
  `alter table (${QNAME}) enable row level security;$`,
  `revoke all on function (${QNAME})\\(`,
  `revoke all on (?:table|sequence) (${QNAME}) from `,
].map((s) => new RegExp(`^${s}`));

// محفز على جدول المخطِّط بدالة منا (public أو leaders وليست planner_*) يبقى لنا
const ourTriggerFn = (q) => { const x = split(q); return !x || (['public', 'leaders'].includes(x.schema) && !isPlanner(x.schema, x.name)); };

/** يعيد (كتلة) => هل هي للمخطِّط. يأخذ كل كتل الطرفين ليعرف دالة المحفز المعطّل من تعريفه */
export function plannerBlocks(allBlocks) {
  const guards = new Set();
  for (const b of allBlocks) {
    const m = b.match(TRIGGER_BLOCK);
    if (m && ourTriggerFn(m[3])) guards.add(`${JSON.stringify(split(m[2]))}.${unquote(m[1])}`);
  }
  return (b) => {
    let m = b.match(FN_BLOCK); if (m) return owned(m[1]);
    m = b.match(TRIGGER_BLOCK); if (m) return owned(m[2]) && !ourTriggerFn(m[3]);
    m = b.match(TRIGGER_STATE); if (m) return owned(m[1]) && !guards.has(`${JSON.stringify(split(m[1]))}.${unquote(m[2])}`);
    m = b.match(FK_BLOCK); if (m) return owned(m[1]) && (owned(m[2]) || split(m[2])?.schema === 'auth');
    m = b.match(POLICY_BLOCK); if (m) return owned(m[1]);
    for (const re of SIMPLE) { m = b.match(re); if (m) return owned(m[1]); }
    return false;
  };
}

// ── ما تبلغه دالة SECURITY DEFINER للمخطِّط من جسمها ──
const SYSTEM = new Set(['auth', 'pg_catalog', 'information_schema', 'pg_temp']);
const WORD = /[A-Za-z_\u0080-\uffff]/;
const WORD_REST = /[\w$\u0080-\uffff]/;

// رموز النص بلا تعليقات: id (بحرف صغير ما لم يُقتبس)، وstr (نص حرفي أو بين علامتي دولار)، وما سواهما حرفه
function tokenize(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (s.startsWith('--', i)) { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; continue; }
    if (s.startsWith('/*', i)) {
      let d = 1; i += 2;
      while (i < s.length && d) { if (s.startsWith('/*', i)) { d++; i += 2; } else if (s.startsWith('*/', i)) { d--; i += 2; } else i++; }
      continue;
    }
    if (c === "'") {
      const last = out[out.length - 1];
      const esc = last?.t === 'id' && last.v === 'e' && last.end === i;
      if (esc) out.pop();
      let v = ''; i++;
      while (i < s.length) {
        if (esc && s[i] === '\\') { v += s[i + 1] ?? ''; i += 2; continue; }
        if (s[i] === "'") { if (s[i + 1] === "'") { v += "'"; i += 2; continue; } break; }
        v += s[i++];
      }
      i++; out.push({ t: 'str', v }); continue;
    }
    if (c === '"') {
      let v = ''; i++;
      while (i < s.length) { if (s[i] === '"') { if (s[i + 1] === '"') { v += '"'; i += 2; continue; } break; } v += s[i++]; }
      i++; out.push({ t: 'id', v, quoted: true, end: i }); continue;
    }
    const tag = c === '$' && s.slice(i).match(/^\$(?:[A-Za-z_]\w*)?\$/)?.[0];
    if (tag) { const e = s.indexOf(tag, i + tag.length); out.push({ t: 'str', v: s.slice(i + tag.length, e < 0 ? s.length : e) }); i = e < 0 ? s.length : e + tag.length; continue; }
    if (WORD.test(c)) { let j = i + 1; while (j < s.length && WORD_REST.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j).toLowerCase(), end: j }); i = j; continue; }
    out.push({ t: c }); i++;
  }
  return out;
}

const FROM_FN = new Set(['extract', 'substring', 'trim', 'overlay', 'position']);
const KEEP = new Set(['only', 'lateral', 'table', 'if', 'exists', 'not']);
const STOP = new Set(['where', 'group', 'order', 'limit', 'offset', 'having', 'union', 'except', 'intersect', 'window', 'returning', 'set',
  'values', 'select', 'on', 'of', 'loop', 'then', 'strict', 'nowait', 'skip', 'with', 'as']);

// العلاقات في موضع علاقة (from وjoin وinsert into وupdate وtruncate…) وكل leaders.<اسم>، وكل نداء لدالة في fns. الشك يُحسب بلوغًا
function scan(toks, { catalog, fns, path }, hit, called) {
  const ctes = new Set();
  toks.forEach((t, i) => { if (t.t === 'id' && toks[i + 1]?.v === 'as' && (toks[i + 2]?.t === '(' || ['materialized', 'not'].includes(toks[i + 2]?.v))) ctes.add(t.v); });
  let ctx = { from: false, expect: null };
  const stack = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], prev = toks[i - 1];
    if (t.t === '(') { stack.push(ctx); ctx = { from: false, expect: prev?.t === 'id' && !KEEP.has(prev.v) && prev.v !== 'from' && prev.v !== 'join' ? null : ctx.expect, fn: prev?.t === 'id' && FROM_FN.has(prev.v) }; continue; }
    if (t.t === ')') { ctx = stack.pop() || { from: false, expect: null }; ctx.expect = null; continue; }
    if (t.t === ',') { if (ctx.from) ctx.expect = 'rel'; continue; }
    if (t.t === ';') { ctx = { from: false, expect: null }; stack.length = 0; continue; }
    if (t.t !== 'id') { ctx.expect = null; continue; }
    if (!t.quoted && prev?.t !== '.') {
      if (t.v === 'from') { if (prev?.v !== 'distinct' && !ctx.fn) { ctx.from = true; ctx.expect = 'rel'; } continue; }
      if (t.v === 'join' || t.v === 'update' || t.v === 'truncate') { ctx.expect = 'rel'; continue; }
      if (t.v === 'into') { ctx.expect = ['insert', 'merge'].includes(prev?.v) ? 'insert' : null; continue; }
      if (t.v === 'using') { ctx.expect = 'known'; continue; }
      if (t.v === 'copy' || (t.v === 'table' && !ctx.expect)) { ctx.expect = 'known'; continue; }
      if (KEEP.has(t.v)) continue;
      if (STOP.has(t.v)) { ctx.expect = null; if (!['on', 'as', 'of'].includes(t.v)) ctx.from = false; continue; }
    }
    if (prev?.t === '.') continue;
    const qualified = toks[i + 1]?.t === '.' && toks[i + 2]?.t === 'id';
    const call = toks[i + (qualified ? 3 : 1)]?.t === '(' && ctx.expect !== 'insert';
    const mode = ctx.expect; ctx.expect = null;
    if (call) for (const s of qualified ? [t.v] : path) { const id = `${s}.${qualified ? toks[i + 2].v : t.v}`; if (fns.has(id)) called(id); }
    if (qualified) {
      const n = toks[i + 2].v;
      if (t.v === 'leaders') hit('leaders', n);
      else if (call || SYSTEM.has(t.v) || isPlanner(t.v, n)) continue;
      else if (catalog.has(`${t.v}.${n}`) || (mode && mode !== 'known')) hit(t.v, n);
    } else if (mode && !call && !ctes.has(t.v)) {
      for (const s of path) if (!SYSTEM.has(s) && !isPlanner(s, t.v) && catalog.has(`${s}.${t.v}`)) hit(s, t.v);
    }
  }
}

// نص الأمر بعد execute مقروء كله: نص حرفي وحده، أو format وحدها بنص كل خاناته %L (قيمة لا اسم)، ولا كتلة do ولا execute داخله
function readable(toks, i) {
  const q = [];
  for (let j = i + 1; j < toks.length && toks[j].t !== ';' && !(toks[j].t === 'id' && ['into', 'using', 'loop'].includes(toks[j].v)); j++) q.push(toks[j]);
  let whole = q.length === 1 && q[0].t === 'str' ? q[0].v : null;
  if (q[0]?.v === 'format' && q[1]?.t === '(' && q[2]?.t === 'str' && [',', ')'].includes(q[3]?.t)) {
    let depth = 0;
    const close = q.findIndex((t) => { if (t.t === '(') depth++; return t.t === ')' && --depth === 0; });
    if (close === q.length - 1 && !q[2].v.replace(/%%|%(?:\d+\$)?L/g, '').includes('%')) whole = q[2].v;
  }
  return whole !== null && !/(?:^|;)\s*do\b|\bexecute\b/i.test(whole);
}

const HOST = /\bleaders\.sunkvalue\.com\b/gi;
/**
 * ما تبلغه الدالة خارج جداول المخطِّط وauth: { leaders: هل تذكر المخطط leaders, relations: ['vault.decrypted_secrets', …], calls: ما تناديه من
 * fns, dynamic: هل فيها execute, opaque: هل فيها execute لأمر لا يُقرأ كله من نصها }. catalog مجموعة 'مخطط.علاقة' لكل ما ليس للمخطِّط،
 * وfns ما يُعرف من الدوال بمفتاح 'مخطط.اسم' (Map أو Set).
 */
export function definerReach(body, { catalog = new Set(), fns = new Set(), searchPath = '' } = {}) {
  const toks = tokenize(String(body || ''));
  const path = searchPath ? searchPath.split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean) : ['public'];
  let leaders = path.includes('leaders');
  const relations = new Set();
  const calls = new Set();
  const hit = (s, n) => { if (s === 'leaders') leaders = true; else relations.add(`${s}.${n}`); };
  const called = (id) => calls.add(id);
  scan(toks, { catalog, fns, path }, hit, called);
  const executes = toks.flatMap((t, i) => (t.t === 'id' && !t.quoted && t.v === 'execute' && !['function', 'procedure', 'on'].includes(toks[i + 1]?.v) ? [i] : []));
  const dynamic = executes.length > 0;
  const setsPath = toks.some((t) => t.v === 'search_path');
  for (const t of toks) {
    if (t.t !== 'str') continue;
    const v = t.v.replace(HOST, '');
    if (/\bleaders"?\s*\.\s*["\w%]/i.test(v) || ((dynamic || setsPath) && /\bleaders\b/i.test(v))) leaders = true;
    if (dynamic) scan(tokenize(v), { catalog, fns, path }, hit, called);
  }
  if (setsPath && toks.some((t) => t.t === 'id' && t.v === 'leaders')) leaders = true;
  return { leaders, relations: [...relations].sort(), calls: [...calls].sort(), dynamic, opaque: executes.some((i) => !readable(toks, i)) };
}

/**
 * نداء دالة من دالة SECURITY DEFINER للمخطِّط يعمل بصلاحية مالكها، فما تبلغه المناداة يبلغه من ينفذ دالة المخطِّط.
 * يعيد (id, roles) => هل يبلغ النداء leaders أو مخزن الأسرار بما ليس لهذه الأدوار مباشرة، مباشرة أو عبر ما تناديه الدالة بعدها.
 * functions صفوف FUNCTION_CATALOG_QUERY. دالة SECURITY DEFINER ينفذها هؤلاء مباشرة لا يزيدهم نداؤها شيئًا: يحكم عليها فحصها وحدها.
 */
export function callReach(functions, catalog) {
  const fns = new Map();
  for (const f of functions) fns.set(f.id, [...(fns.get(f.id) || []), f]);
  const facts = new Map();
  const of = (f) => { if (!facts.has(f)) facts.set(f, definerReach(f.body, { catalog, fns, searchPath: f.path || '' })); return facts.get(f); };
  const reaches = (id, roles, seen = new Set()) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return (fns.get(id) || []).some((f) => {
      if (f.definer && roles.length && roles.every((r) => f.exec_roles.includes(r))) return false;
      const x = of(f);
      return x.leaders || x.relations.some((r) => r.startsWith('vault.')) || x.calls.some((c) => reaches(c, roles, seen));
    });
  };
  return { fns, reaches };
}
