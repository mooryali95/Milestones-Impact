// حارس ناتج فحوص verify-*.sql: المستودع علني وسير migrate.yml يطبع ناتجها في سجل يقرؤه أي أحد، فلا يصل إليه اسم ولا بريد
// ولا هاتف ولا نص كتبه شخص. يتتبع كل عمود من جدوله إلى آخر select في الاستعلام (عبر with والاستعلامات الفرعية والأسماء البديلة
// والتجميع مثل string_agg)، ويعيد ما يصل الناتج منه. يستعمله apply-migration.mjs قبل التشغيل، والاختبار scripts/ops/verify-output.test.js.
//
// القاعدة: عمود الجدول غير المحتوى ممنوع حتى يُعرف أنه رمز أو معرّف أو تاريخ (OPEN)، فعمود جديد لم يُصنَّف يُرفض لا يمر.
// استعمال العمود الشخصي في where وjoin وgroup by وفي المقارنة والعد وexists مسموح: لا قيمة تخرج منه.
import { statements } from './migration-sql.mjs';

/** استعلام قراءة وحده: يبدأ بـ select أو with، ولا كلمة كتابة فيه ولو داخل نص. يستعمله apply-migration.mjs --verify قبل التشغيل */
export const isReadQuery = (sql) => /^(select|with)\b/i.test(sql) && !/\b(insert|update|delete|drop|alter|create|truncate|grant|revoke)\b/i.test(sql);

// جداول محتوى وإعداد وقياس تشغيل: نصوصها ليست لأشخاص (وأعمدة PERSONAL ممنوعة فيها أيضًا)
export const CONTENT_TABLES = new Set(['action_timings', 'cron_runs', 'dimensions', 'handbook_modules', 'instruments', 'journey_stages', 'katon_sentences',
  'katon_topics', 'lab_items', 'learning_models', 'levels', 'placement_model', 'program_milestones', 'program_versions', 'programs', 'questions',
  'schema_migrations', 'stage_requirements', 'track_profiles', 'tracks'].map((t) => `leaders.${t}`));
const isContent = (t) => CONTENT_TABLES.has(t) || /^(information_schema|pg_catalog|cron)\./.test(t) || /^pg_/.test(t);
// أعمدة شخصية باسمها في أي جدول
export const PERSONAL = /(^|_)(e?mail|phone|mobile|full_name|first_name|last_name|contact_name|author_name|employer_name|name_en|short_name|password|secret|token|token_hash|ip|ip_hash|user_agent|actor|note|notes|notes_ar|comment|bio|linkedin_url|cv_path|address|iban|birth|passport|national_id)$|_by$|^(last_login_at|last_sign_in_at)$/;
// أعمدة ممنوعة في جدولها وحده ولو كان اسمها في OPEN: رمز يفتح شيئًا لمن يكتبه، أو نص كتبه مشارك، أو مفتاح يحمل هوية
const SPECIAL = { 'leaders.cron_runs': ['errors'], 'leaders.audit_log': ['entity_id'], 'public.admin_audit_log': ['target_id'],
  'leaders.sponsor_codes': ['code'], 'leaders.hall_sessions': ['code'], 'leaders.workshop_commitments': ['action'], 'leaders.idempotency_keys': ['key'] };
// رموز وأعداد لا يكتبها شخص (قيم مقيدة في القاعدة أو أرقام)
const OPEN = new Set(['id', 'act', 'action', 'active', 'actor_type', 'at', 'build', 'capacity', 'card_gate', 'code', 'content_level', 'count', 'deleted', 'delivery_default', 'dimension', 'dimensions',
  'entity', 'hidden_requirements', 'job', 'key', 'kind', 'level', 'level_mode', 'levels', 'method', 'optional', 'outcome', 'phase', 'project_mode', 'relation', 'role', 'roles',
  'schedule', 'score', 'seats', 'source', 'stage_key', 'status', 'supervision', 'tries', 'tried', 'used', 'via', 'weekly_hours']);
const openName = (c) => OPEN.has(c) || /_(id|at|on|count)$/.test(c) || /^(is|has)_/.test(c);
// أعمدة json بنيتها من الخادم: مفتاح مسمى منها يُحكم عليه باسمه، والعمود كله ممنوع
const STRUCTURED_JSON = new Set(['leaders.audit_log.after', 'leaders.audit_log.before', 'leaders.app_settings.value', 'leaders.cohorts.delivery']);

// دوال ناتجها عدد أو منطقي أو اسم مفتاح: لا قيمة تخرج منها
const CLEAR_FN = new Set(['count', 'exists', 'length', 'char_length', 'octet_length', 'jsonb_array_length', 'array_length', 'cardinality', 'bool_and', 'bool_or', 'every',
  'jsonb_object_keys', 'jsonb_typeof', 'row_number', 'rank', 'corr', 'covar_samp', 'now', 'to_regclass', 'has_table_privilege', 'has_function_privilege']);
const COMPARE = new Set(['=', '<>', '!=', '<', '>', '<=', '>=', '~', '~*', '!~', '!~*', '@>', '<@', '?', '?|', '?&', 'and', 'or', 'not', 'is', 'in', 'like', 'ilike', 'between', 'similar', 'isnull', 'notnull']);
const JOIN = new Set(['join', 'left', 'right', 'full', 'inner', 'cross', 'outer', 'natural']);
const CLAUSE_END = new Set(['where', 'group', 'having', 'order', 'limit', 'offset', 'window', 'for', 'fetch']);
const NOT_ALIAS = new Set([...JOIN, ...CLAUSE_END, 'on', 'using', 'with', 'lateral', 'union', 'intersect', 'except', 'tablesample']);
const LITERAL_WORD = new Set(['null', 'true', 'false', 'current_date', 'current_timestamp', 'distinct', 'all', 'array', 'at', 'time', 'zone', 'asc', 'desc', 'nulls', 'first', 'last', 'from', 'escape',
  'date', 'interval', 'timestamp', 'timestamptz', 'time', 'uuid', 'numeric', 'separator', 'variadic', 'collate', 'default', 'rows', 'any', 'some', 'year', 'month', 'day', 'hour', 'epoch', 'both', 'leading', 'trailing', 'then']);

function tokenize(sql) {
  const out = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const rest = sql.slice(i);
    let m;
    if ((m = /^\s+/.exec(rest)) || (m = /^--[^\n]*/.exec(rest)) || (m = /^\/\*[\s\S]*?\*\//.exec(rest))) { i += m[0].length; continue; }
    if ((m = /^[eE]'(?:[^'\\]|\\[\s\S]|'')*'/.exec(rest)) || (m = /^'(?:[^']|'')*'/.exec(rest))) { out.push({ t: 'str', v: m[0].replace(/^[eE]?'|'$/g, '').replace(/''/g, "'") }); i += m[0].length; continue; }
    if ((m = /^\$(\w*)\$[\s\S]*?\$\1\$/.exec(rest))) { out.push({ t: 'str', v: m[0] }); i += m[0].length; continue; }
    if ((m = /^"((?:[^"]|"")*)"/.exec(rest))) { out.push({ t: 'id', v: m[1] }); i += m[0].length; continue; }
    if ((m = /^\d+(\.\d+)?/.exec(rest))) { out.push({ t: 'num', v: m[0] }); i += m[0].length; continue; }
    if ((m = /^[\p{L}_][\p{L}\p{N}_$]*/u.exec(rest))) { out.push({ t: 'id', v: m[0].toLowerCase() }); i += m[0].length; continue; }
    if ((m = /^(->>|->|#>>|#>|\|\||::|<>|!=|<=|>=|!~\*|!~|~\*|@>|<@|\?\||\?&|[-+*/%=<>~?,.()[\];:&|^#@])/.exec(rest))) { out.push({ t: 'op', v: m[0] }); i += m[0].length; continue; }
    throw new Error(`رمز غير مفهوم: ${rest.slice(0, 10)}`);
  }
  return out;
}

// أقواس متداخلة، وcase ... end عقدة واحدة
function tree(tokens) {
  let i = 0;
  const read = (stop) => {
    const nodes = [];
    while (i < tokens.length) {
      const k = tokens[i++];
      if (k.v === stop && (k.t === 'op' || k.t === 'id')) return nodes;
      if (k.t === 'op' && k.v === '(') nodes.push({ t: 'group', nodes: read(')') });
      else if (k.t === 'op' && k.v === '[') nodes.push({ t: 'index', nodes: read(']') });
      else if (k.t === 'id' && k.v === 'case') nodes.push({ t: 'case', nodes: read('end') });
      else nodes.push(k);
    }
    if (stop) throw new Error(`لا إغلاق لـ ${stop}`);
    return nodes;
  };
  return read(null);
}

const is = (n, v) => !!n && (n.t === 'id' || n.t === 'op') && n.v === v;
const split = (nodes, v) => { const out = [[]]; for (const n of nodes) if (is(n, v)) out.push([]); else out.at(-1).push(n); return out; };
const SET_OP = ['union', 'intersect', 'except'];
// (select ...) وحدها أو يتبعها union؛ و(select ...) || 'نص' تعبير لا استعلام
const isQuery = (nodes) => is(nodes[0], 'select') || is(nodes[0], 'with') || is(nodes[0], 'values')
  || (nodes[0]?.t === 'group' && (nodes.length === 1 || SET_OP.some((v) => is(nodes[1], v))) && isQuery(nodes[0].nodes));

// الأثر: from = الأعمدة الممنوعة التي تصل القيمة منها، وtext = هل تحمل نصًا من جدول محتوى (كلماته ليست من الملف)
const NONE = () => ({ from: new Set(), text: false });
const merge = (...xs) => { const r = NONE(); for (const x of xs) { x.from.forEach((f) => r.from.add(f)); r.text ||= x.text; } return r; };
const bad = (s) => ({ from: new Set([s]), text: false });

function columnOf(table, col) {
  if (/^(is|has)_/.test(col)) return NONE();
  const closed = PERSONAL.test(col) || (SPECIAL[table] || []).includes(col);
  if (isContent(table) && !closed) return { from: new Set(), text: !/_(id|at|on)$/.test(col) };
  if (!closed && openName(col)) return NONE();
  return bad(`${table}.${col}`);
}
const allOf = (src) => (src.table ? (isContent(src.table) ? { from: new Set(), text: true } : bad(`${src.table}.*`)) : merge(...src.cols.map((c) => c.val)));
function fieldOf(src, col) {
  if (src.table) return columnOf(src.table, col);
  const hit = src.cols.find((c) => c.name === col);
  if (hit) return hit.val;
  // أعمدة * من جدول: بحكم الجدول
  const wild = src.cols.filter((c) => c.star);
  return wild.length ? merge(...wild.map((c) => columnOf(c.star, col))) : null;
}

const lookup = (scope, alias) => { for (let s = scope; s; s = s.up) { const hit = s.sources.find((x) => x.alias === alias); if (hit) return hit; } return null; };
function unqualified(scope, col) {
  for (let s = scope; s; s = s.up) {
    if (!s.sources.length) continue;
    const named = s.sources.filter((x) => !x.table).map((x) => fieldOf(x, col)).filter(Boolean);
    if (named.length) return merge(...named);
    const whole = s.sources.find((x) => x.alias === col);
    if (whole) return allOf(whole);
    const tables = s.sources.filter((x) => x.table);
    if (tables.length) return merge(...tables.map((x) => columnOf(x.table, col)));
  }
  return bad(col);
}

function expr(nodesIn, scope) {
  let nodes = nodesIn;
  // order by داخل التجميع لا يُطبع
  const ord = nodes.findIndex((n, i) => is(n, 'order') && is(nodes[i + 1], 'by'));
  if (ord >= 0) nodes = nodes.slice(0, ord);
  // المقارنة تخرج منطقًا. و~ و? بأولوية ||: ما يليها من || يُلصق بالناتج فلا يمحوه
  const last = nodes.findLastIndex((n) => is(n, '||'));
  if (nodes.some((n, i) => (n.t === 'op' || n.t === 'id') && COMPARE.has(n.v) && (!/^[~!?@<][~*?|&@>]*$/.test(n.v) || /^(<|<>|!=)$/.test(n.v) || i > last))) return NONE();
  if (isQuery(nodes)) return merge(...query(nodes, scope).map((c) => c.val));
  const parts = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.t === 'case') { parts.push(caseOf(n.nodes, scope)); continue; }
    if (n.t === 'group' || n.t === 'index') {
      const inner = is(n.nodes[0], 'distinct') ? n.nodes.slice(1) : n.nodes;
      if (n.t === 'index' && !is(nodes[i - 1], 'array')) continue;   // x[1]
      parts.push(isQuery(inner) ? merge(...query(inner, scope).map((c) => c.val)) : merge(...split(inner, ',').map((x) => expr(x, scope))));
      continue;
    }
    if (is(n, '::')) { i++; if (is(nodes[i + 1], '.')) i += 2; if (nodes[i + 1]?.t === 'group') i++; continue; }
    if (is(n, 'filter') || is(n, 'over') || is(n, 'within')) { while (nodes[i + 1] && nodes[i + 1].t !== 'group') i++; i++; continue; }
    if (is(n, '->>') || is(n, '->') || is(n, '#>>') || is(n, '#>') || is(n, '-')) continue;
    if (n.t !== 'id') continue;
    if (LITERAL_WORD.has(n.v) && !is(nodes[i + 1], '.') && nodes[i + 1]?.t !== 'group') continue;
    const path = [n.v];
    while (is(nodes[i + 1], '.') && (nodes[i + 2]?.t === 'id' || is(nodes[i + 2], '*'))) { path.push(nodes[i + 2].v); i += 2; }
    // مفتاح مسمى من json: x->>'key'
    const key = (at) => ((is(nodes[at], '->>') || is(nodes[at], '->')) && nodes[at + 1]?.t === 'str' && !is(nodes[at + 2], '->') && !is(nodes[at + 2], '->>') ? nodes[at + 1].v : null);
    if (nodes[i + 1]?.t === 'group') {
      const fn = path.at(-1);
      const args = nodes[++i].nodes;
      if (CLEAR_FN.has(fn)) continue;
      // استعلام داخل نص: لا يُقبل إلا عدًّا وحده (عدّ الصفوف في جداول تُعرف وقت التشغيل)
      if (/_to_xml|^dblink/.test(fn)) { parts.push(countOnly(args) ? NONE() : bad('استعلام داخل نص')); continue; }
      const alias = args.length === 1 && args[0].t === 'id' && lookup(scope, args[0].v);
      if ((fn === 'to_jsonb' || fn === 'row_to_json') && alias) {
        const k = key(i + 1);
        parts.push((k && fieldOf(alias, k)) || allOf(alias));
        if (k) i += 2;
        continue;
      }
      const inner = is(args[0], 'distinct') ? args.slice(1) : args;
      parts.push(isQuery(inner) ? merge(...query(inner, scope).map((c) => c.val)) : merge(...split(inner, ',').map((x) => expr(x, scope))));
      continue;
    }
    const k = key(i + 1);
    const src = path.length > 1 ? lookup(scope, path.at(-2)) : null;
    if (path.at(-1) === '*') { parts.push(src ? allOf(src) : bad('*')); continue; }
    if (path.length > 1 && !src) { parts.push(columnOf(path.slice(0, -1).join('.'), path.at(-1))); continue; }
    const val = src ? fieldOf(src, path.at(-1)) || bad(path.join('.')) : unqualified(scope, path[0]);
    if (k && val.from.size && [...val.from].every((f) => STRUCTURED_JSON.has(f))) {
      const c = columnOf('json', k);
      parts.push(c.from.size ? bad(`${[...val.from][0]}->>'${k}'`) : NONE());
      i += 2;
    } else parts.push(val);
  }
  return merge(...parts);
}

const countOnly = (args) => {
  const q = (args[0]?.t === 'str' ? args[0] : is(args[0], 'format') && args[1]?.nodes?.[0]?.t === 'str' ? args[1].nodes[0] : null)?.v || '';
  return /^select count\(\*\)(?: (?:as )?\w+)? from /.test(q) && !/\b(union|intersect|except)\b/i.test(q);
};

// then وelse وحدهما يخرجان من case
function caseOf(nodes, scope) {
  const parts = [];
  let cur = null;
  for (const n of nodes) {
    if (is(n, 'when')) { if (cur) parts.push(cur); cur = null; } else if (is(n, 'then') || is(n, 'else')) { if (cur) parts.push(cur); cur = []; } else cur?.push(n);
  }
  if (cur) parts.push(cur);
  return merge(...parts.map((p) => expr(p, scope)));
}

function fromClause(nodes, scope) {
  let i = 0;
  const aliasAt = () => {
    if (is(nodes[i], 'with') && is(nodes[i + 1], 'ordinality')) i += 2;
    if (is(nodes[i], 'as')) i++;
    let alias = null, cols = null;
    if (nodes[i]?.t === 'id' && !NOT_ALIAS.has(nodes[i].v)) { alias = nodes[i++].v; if (nodes[i]?.t === 'group') cols = split(nodes[i++].nodes, ',').map((c) => c[0]?.v); }
    return { alias, cols };
  };
  const rename = (cols, names) => (names ? cols.map((c, k) => (names[k] ? { ...c, name: names[k], star: null } : c)) : cols);
  while (i < nodes.length) {
    const n = nodes[i];
    if (is(n, ',') || is(n, 'lateral') || is(n, 'only') || (n.t === 'id' && JOIN.has(n.v))) { i++; continue; }
    if (is(n, 'using')) { i += 2; continue; }
    if (is(n, 'on')) { i++; while (i < nodes.length && !is(nodes[i], ',') && !(nodes[i].t === 'id' && JOIN.has(nodes[i].v) && nodes[i + 1]?.t !== 'group')) i++; continue; }
    if (n.t === 'group') {
      i++;
      if (isQuery(n.nodes)) { const q = query(n.nodes, scope); const a = aliasAt(); scope.sources.push({ alias: a.alias, cols: rename(q, a.cols) }); } else { fromClause(n.nodes, scope); aliasAt(); }
      continue;
    }
    if (n.t !== 'id') throw new Error('مصدر غير مفهوم في from');
    const path = [n.v]; i++;
    while (is(nodes[i], '.')) { path.push(nodes[i + 1].v); i += 2; }
    if (nodes[i]?.t === 'group') {
      const fn = path.at(-1);
      const val = CLEAR_FN.has(fn) || fn === 'generate_series' ? NONE() : merge(...split(nodes[i].nodes, ',').map((x) => expr(x, scope)));
      i++;
      const a = aliasAt();
      const names = a.cols || [a.alias || fn, 'key', 'value', 'ordinality'];
      scope.sources.push({ alias: a.alias || fn, cols: names.map((name) => ({ name, val })) });
      continue;
    }
    const cte = path.length === 1 ? lookupCte(scope, path[0]) : null;
    const a = aliasAt();
    const alias = a.alias || path.at(-1);
    scope.sources.push(cte ? { alias, cols: rename(cte, a.cols) } : { alias, table: path.join('.') });
  }
}
const lookupCte = (scope, name) => { for (let s = scope; s; s = s.up) if (s.ctes.has(name)) return s.ctes.get(name); return null; };

function selectOf(nodes, up) {
  if (nodes.length === 1 && nodes[0].t === 'group') return query(nodes[0].nodes, up);
  if (is(nodes[0], 'values')) {
    const rows = split(nodes.slice(1), ',').map((r) => split(r[0]?.nodes || [], ','));
    return (rows[0] || []).map((_, k) => ({ name: `column${k + 1}`, val: merge(...rows.map((r) => expr(r[k] || [], up))) }));
  }
  if (!is(nodes[0], 'select')) throw new Error('استعلام غير مفهوم');
  let list = nodes.slice(1);
  if (is(list[0], 'distinct')) list = is(list[1], 'on') ? list.slice(3) : list.slice(1);
  if (is(list[0], 'all')) list = list.slice(1);
  const scope = { sources: [], ctes: new Map(), up };
  // «is distinct from» في قائمة select ليست from الاستعلام
  const at = list.findIndex((n, k) => is(n, 'from') && !is(list[k - 1], 'distinct'));
  const end = (from) => { const k = list.findIndex((n, j) => j >= from && n.t === 'id' && CLAUSE_END.has(n.v)); return k < 0 ? list.length : k; };
  if (at >= 0) fromClause(list.slice(at + 1, end(at + 1)), scope);
  const out = [];
  for (const item of split(list.slice(0, at >= 0 ? at : end(0)), ',')) {
    if (!item.length) continue;
    if (is(item.at(-1), '*') && (item.length === 1 || is(item.at(-2), '.'))) {
      for (const s of item.length === 1 ? scope.sources : [lookup(scope, item[0].v)]) {
        if (!s) throw new Error('* من مصدر مجهول');
        if (s.table) out.push({ name: '*', star: s.table, val: allOf(s) }); else out.push(...s.cols);
      }
      continue;
    }
    let body = item, name = null;
    const prev = item.at(-2);
    if (is(prev, 'as')) { name = item.at(-1).v; body = item.slice(0, -2); } else if (item.length > 1 && item.at(-1).t === 'id' && !LITERAL_WORD.has(item.at(-1).v)
      && (['group', 'case', 'str', 'num', 'index'].includes(prev.t) || (prev.t === 'id' && !COMPARE.has(prev.v)))) { name = item.at(-1).v; body = item.slice(0, -1); } else {
      const last = body.filter((n, k) => n.t === 'id' && !is(body[k - 1], '::')).at(-1);
      name = last ? last.v : '?column?';
    }
    out.push({ name, val: expr(body, scope) });
  }
  return out;
}

function query(nodesIn, up) {
  let nodes = nodesIn;
  const scope = { sources: [], ctes: new Map(), up };
  if (is(nodes[0], 'with')) {
    let i = 1;
    if (is(nodes[i], 'recursive')) i++;
    for (;;) {
      const name = nodes[i++].v;
      let cols = null;
      if (nodes[i]?.t === 'group') cols = split(nodes[i++].nodes, ',').map((c) => c[0].v);
      if (!is(nodes[i++], 'as')) throw new Error('with بلا as');
      while (is(nodes[i], 'not') || is(nodes[i], 'materialized')) i++;
      const body = nodes[i++].nodes;
      const named = (q) => (cols ? q.map((c, k) => ({ ...c, name: cols[k] || c.name })) : q);
      // المتكرر يقرأ نفسه: الفرع الأول أولًا ثم الكل
      const first = body.findIndex((n) => is(n, 'union'));
      if (first > 0) scope.ctes.set(name, named(query(body.slice(0, first), scope)));
      let q = named(query(body, scope));
      scope.ctes.set(name, q);
      if (first > 0) { q = named(query(body, scope)); scope.ctes.set(name, q); }
      if (!is(nodes[i], ',')) break;
      i++;
    }
    nodes = nodes.slice(i);
  }
  const branches = [[]];
  for (const n of nodes) { if (SET_OP.some((v) => is(n, v))) branches.push([]); else if (!(branches.at(-1).length === 0 && is(n, 'all'))) branches.at(-1).push(n); }
  const cols = branches.map((b) => selectOf(b, scope));
  return cols[0].map((c, k) => ({ ...c, val: merge(...cols.map((x) => (x[k] || c).val)) }));
}

/** أعمدة ناتج استعلام قراءة واحد: [{ name, exposes: [جدول.عمود], text }]. يرمي على ما لا يفهمه، فيُرفض لا يمر */
export function outputColumns(sql) {
  return query(tree(tokenize(sql).filter((k) => k.v !== ';' || k.t === 'str')), null)
    .map((c) => ({ name: c.name, exposes: [...c.val.from].sort(), text: c.val.text }));
}

/** ما يكشفه الاستعلام: سطر عربي لكل عمود، وفارغة إن كان ناتجه أعدادًا ومعرّفات ورموزًا */
export function exposures(sql) {
  const out = [];
  for (const s of statements(sql)) {
    if (/^(begin|rollback|commit|set)\b/.test(s.code)) continue;
    let cols;
    try { cols = outputColumns(s.text); } catch (e) { out.push(`تعذّر تحليل الاستعلام (السطر ${s.line}: ${e.message})، فلا يُعرف ما يطبعه: بسّطه`); continue; }
    for (const c of cols) {
      if (c.exposes.length) out.push(`العمود «${c.name}» يطبع ${c.exposes.join('، ')} في سجل علني: اطبع عددًا أو معرّفًا (left(id::text, 8)) أو صنفًا بـ case بدله`);
      else if (PERSONAL.test(c.name) || c.name === 'name') out.push(`العمود «${c.name}» باسم حقل شخصي: سمّه بما يعدّه أو احذفه`);
    }
  }
  return out;
}

/** فحوص ملف verify-*.sql كما يقسمها المشغّل: سطر «-- n) العنوان» ثم استعلام واحد */
export function checksOf(text) {
  return text.split(/^(?=-- \d+\) )/m).filter((c) => /^-- \d+\) /.test(c))
    .map((c) => ({ title: c.split('\n')[0].slice(3).trim(), sql: c.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim().replace(/;\s*$/, '') }));
}
