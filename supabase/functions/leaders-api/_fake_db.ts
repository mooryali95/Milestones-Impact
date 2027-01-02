// قاعدة في الذاكرة لاختبارات Deno (طابور البريد وتنفيذ الحذف): تصفية eq وneq وis وnot وin وlt وgte وlte وlike وilike وor، وترتيب بأكثر من عمود،
// وlimit والعدّ، والإدراج والتحديث والحذف، وكل كتابة تُسجَّل. fail: جدول وأعمدة يُرفض بها الطلب (ترحيل لم يُطبَّق)
import { db } from './core.ts';
import { invalidateListCache } from './list-cache.ts';
import { resetOwnWork } from './own-work.ts';
import { orgCurrentCohort } from './cohort-intake.js';

type Row = Record<string, any>;
export type Write = { table: string; kind: 'insert' | 'update' | 'delete' | 'upsert'; value?: any; ids?: string[] };
export type FakeOpts = {
  fail?: (table: string, op: { kind: string; cols?: string; value?: any }) => { code?: string; message: string } | null;
  // أثر القيود بعد الحذف (on delete set null مثلًا)
  onDelete?: (table: string, rows: Row[], tables: Record<string, Row[]>) => void;
  // دوال القاعدة (db.rpc). erasure_purge محاكاة افتراضيًا: الشهادات ثم الصف في معاملة واحدة، ولا صف = P0002 بلا أثر
  rpc?: (name: string, args: any, tables: Record<string, Row[]>) => { data: unknown; error: { code?: string; message: string } | null } | null;
  // تضمين PostgREST (participants!inner وأمثاله): حقول تُضاف إلى الصف عند القراءة والتصفية، فيعمل مرشح participants.is_demo
  embed?: (table: string, row: Row, tables: Record<string, Row[]>) => Row | null;
  // زمن محاكى لكل رحلة إلى القاعدة (ms)، لقياس التوازي: يُعدّ عدد الرحلات وأقصى ما كان منها متزامنًا (stats)
  latency?: number;
  // سقف صفوف الطلب الواحد كما في قاعدة الإنتاج (1000)، فتسقط قراءة بلا صفحات
  maxRows?: number;
};

export function installFake(tables: Record<string, Row[]>, opts: FakeOpts = {}) {
  const writes: Write[] = [];
  const stats = { trips: 0, inflight: 0, maxInflight: 0 };
  const trip = <T>(fn: () => T): Promise<T> => {
    stats.trips++; stats.inflight++; stats.maxInflight = Math.max(stats.maxInflight, stats.inflight);
    const wait = opts.latency ? new Promise((r) => setTimeout(r, opts.latency)) : Promise.resolve();
    return wait.then(fn).finally(() => { stats.inflight--; });
  };
  // قاعدة جديدة: لا تُقرأ مجموعة مبادرات محفوظة من قاعدة سابقة (list-cache.ts)
  invalidateListCache();
  resetOwnWork();
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const orders: [string, boolean][] = [];
    let single = false, head = false, limit = Infinity, offset = 0, cols = '*', returning = false;
    let op: { kind: 'select' | 'insert' | 'update' | 'upsert' | 'delete'; value?: any; on?: string; skip?: boolean } = { kind: 'select' };
    const run = () => {
      if (op.kind !== 'select') invalidateListCache();
      const rows = tables[table] || (tables[table] = []);
      const err = opts.fail?.(table, { kind: op.kind, cols, value: op.value });
      if (err) return { data: null, error: err, count: null };
      // upsert بـonConflict: الصف الموجود بالمفتاح نفسه يُحدَّث في مكانه كما في PostgreSQL (ويُترك مع ignoreDuplicates)، وما لا يطابق يُدرج
      if (op.kind === 'upsert' && op.on) {
        writes.push({ table, kind: 'upsert', value: op.value });
        const on = op.on.split(',').map((c) => c.trim());
        const out = (Array.isArray(op.value) ? op.value : [op.value]).map((v: Row) => {
          const hit = rows.find((r) => on.every((c) => String(r[c]) === String(v[c])));
          if (hit) { if (!op.skip) Object.assign(hit, structuredClone(v)); return hit; }
          const added = { id: crypto.randomUUID(), created_at: new Date(Date.now()).toISOString(), ...structuredClone(v) };
          rows.push(added);
          return added;
        });
        return { data: single ? out[0] : out, error: null };
      }
      // created_at بساعة الاختبار (Date.now) كما يختمه now() في القاعدة، لا بساعة الجدار: الملف الذي يثبّت Date.now يقارن به
      if (op.kind === 'insert' || op.kind === 'upsert') {
        writes.push({ table, kind: op.kind, value: op.value });
        const added = (Array.isArray(op.value) ? op.value : [op.value]).map((v: Row) => ({ id: crypto.randomUUID(), created_at: new Date(Date.now()).toISOString(), ...structuredClone(v) }));
        rows.push(...added);
        return { data: single ? added[0] : added, error: null };
      }
      // اسم بديل لحقل نصي من jsonb في الأعمدة (sent_at:pending_update->>sent_at)
      const alias = [...cols.matchAll(/(\w+):(\w+(?:->\w+)*->>\w+)/g)].map((m) => [m[1], m[2]]);
      const view = (r: Row) => { const extra = opts.embed?.(table, r, tables); return extra || alias.length ? { ...r, ...extra, ...Object.fromEntries(alias.map(([k, c]) => [k, json(r, c)])) } : r; };
      const hit = rows.filter((r) => { const v = view(r); return filters.every((f) => f(v)); });
      if (op.kind === 'update') { writes.push({ table, kind: 'update', value: op.value, ids: hit.map((r) => r.id) }); hit.forEach((r) => Object.assign(r, structuredClone(op.value))); }
      if (op.kind === 'delete') {
        writes.push({ table, kind: 'delete', ids: hit.map((r) => r.id) });
        tables[table] = rows.filter((r) => !hit.includes(r));
        opts.onDelete?.(table, hit, tables);
        return { data: returning ? hit : null, error: null };
      }
      if (head) return { data: null, count: hit.length, error: null };
      const sorted = [...hit].sort((a, b) => {
        for (const [c, asc] of orders) { const x = String(get(a, c) ?? ''), y = String(get(b, c) ?? ''); if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1); }
        return 0;
      });
      const out = sorted.slice(offset, offset + Math.min(limit, opts.maxRows ?? Infinity)).map(view);
      return { data: single ? out[0] ?? null : out, error: null, count: hit.length };
    };
    // قيم in بين علامتي اقتباس (بريد فيه نقطة) تُقرأ بلا العلامتين كما يقرؤها PostgREST
    const inList = (v: unknown) => String(v).replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1'));
    // like وilike: % لأي نص و_ لمحرف واحد، كما في PostgreSQL
    const likeRe = (pattern: string, flags: string) => new RegExp(`^${pattern.split('%').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '.')).join('.*')}$`, flags);
    // عمود مضمَّن (participants.is_demo) يُقرأ من الصف المضمَّن نفسه، والعمود المسطح كما كان
    // after->>day: حقل نصي من عمود jsonb كما يقرؤه PostgREST (نص أو null)
    // صف كُتب مساره المضمّن مفتاحًا ('archived->context') يُقرأ منه، ثم ما بعده
    const json = (r: Row, c: string) => { const flat = Object.keys(r).find((k) => k.includes('->') && c.startsWith(`${k}->`)); const x = (flat ? c.slice(flat.length).replace(/^->>?/, '') : c).split(/->>?/).reduce((v: any, k) => v?.[k], flat ? r[flat] : r); return x == null ? null : typeof x === 'object' ? JSON.stringify(x) : String(x); };
    const get = (r: Row, c: string) => (c in r ? r[c] : c.includes('->>') ? json(r, c) : c.split('.').reduce((x: any, k) => x?.[k], r));
    // or بصيغة PostgREST: شروط بفاصلة على المستوى الأعلى، وand(...) متداخلة، وعواملها eq وis وgte وlte وlt وin
    const split = (t: string) => { const out: string[] = []; let d = 0, cur = ''; for (const ch of t) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; };
    const cond = (t: string): ((r: Row) => boolean) => {
      const m = /^(and|or)\((.*)\)$/.exec(t);
      if (m) { const parts = split(m[2]).map(cond); return m[1] === 'and' ? (r) => parts.every((f) => f(r)) : (r) => parts.some((f) => f(r)); }
      const [c, o, ...rest] = t.split('.'); const v = rest.join('.');
      // نفي شرط: col.not.is.null وأمثاله
      if (o === 'not') { const f = cond(`${c}.${v}`); return (r) => !f(r); }
      if (o === 'is') return (r) => (r[c] ?? null) === (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v);
      if (o === 'eq') return (r) => String(r[c]) === v;
      if (o === 'gte') return (r) => r[c] != null && String(r[c]) >= v;
      if (o === 'lte') return (r) => r[c] != null && String(r[c]) <= v;
      if (o === 'lt') return (r) => r[c] != null && String(r[c]) < v;
      if (o === 'in') return (r) => inList(v).includes(String(r[c]));
      if (o === 'like' || o === 'ilike') { const re = likeRe(v, o === 'ilike' ? 'i' : ''); return (r) => r[c] != null && re.test(String(r[c])); }
      throw new Error(`fake or: ${t}`);
    };
    const q: any = {
      select: (c?: string, o?: any) => { if (op.kind !== 'select') returning = true; else cols = c || '*'; if (o?.head) head = true; return q; },
      order: (c: string, o?: { ascending?: boolean }) => { orders.push([c, o?.ascending !== false]); return q; },
      limit: (n: number) => { limit = n; return q; }, range: (a: number, b: number) => { offset = a; limit = b - a + 1; return q; },
      insert: (v: any) => { op = { kind: 'insert', value: v }; return q; },
      upsert: (v: any, o?: { onConflict?: string; ignoreDuplicates?: boolean }) => { op = { kind: 'upsert', value: v, on: o?.onConflict, skip: !!o?.ignoreDuplicates }; return q; },
      update: (v: any) => { op = { kind: 'update', value: v }; return q; },
      delete: () => { op = { kind: 'delete' }; return q; },
      // عمود jsonb يُقارن بنصه كما يرسله PostgREST (eq('doc_options', JSON.stringify(before)) في قرار التظلم)
      eq: (c: string, v: unknown) => { filters.push((r) => { const x = get(r, c) ?? null; return x === v || (typeof v === 'string' && !!x && typeof x === 'object' && JSON.stringify(x) === v); }); return q; },
      or: (t: string) => { filters.push(cond(`or(${t})`)); return q; },
      like: (c: string, v: string) => { const re = likeRe(v, ''); filters.push((r) => r[c] != null && re.test(String(r[c]))); return q; },
      ilike: (c: string, v: string) => { const re = likeRe(v, 'i'); filters.push((r) => r[c] != null && re.test(String(r[c]))); return q; },
      neq: (c: string, v: unknown) => { filters.push((r) => get(r, c) !== v); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; },
      contains: (c: string, v: any) => {
        // نص JSON لمصفوفة كائنات (cs.[{"k":"v"}]): كل كائن مطلوب يحويه أحد عناصر العمود
        if (typeof v === 'string') { const want = JSON.parse(v) as Row[]; filters.push((r) => want.every((w) => (r[c] || []).some((x: Row) => Object.entries(w).every(([k, y]) => x?.[k] === y)))); return q; }
        filters.push((r) => Array.isArray(v) ? v.every((x) => (r[c] || []).includes(x)) : Object.entries(v || {}).every(([k, x]) => (r[c] || {})[k] === x)); return q; },
      is: (c: string, v: unknown) => { filters.push((r) => (get(r, c) ?? null) === v); return q; },
      not: (c: string, o: string, v: unknown) => {
        if (o === 'is') filters.push((r) => (get(r, c) ?? null) !== v);
        else if (o === 'in') filters.push((r) => !inList(v).includes(String(r[c])));
        else filters.push((r) => r[c] !== v);
        return q;
      },
      lt: (c: string, v: string) => { filters.push((r) => String(r[c]) < v); return q; },
      gt: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) > v); return q; },
      gte: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) >= v); return q; },
      lte: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) <= v); return q; },
      maybeSingle: () => { single = true; return q; }, single: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => trip(run).then(ok, bad),
    };
    return q;
  };
  const rpc = (name: string, args: any): Promise<any> => trip(() => {
    const err = opts.fail?.(`rpc:${name}`, { kind: 'rpc', value: args });
    if (err) return { data: null, error: err };
    const own = opts.rpc?.(name, args, tables);
    if (own) return own;
    if (name === 'apply_stage_move') {
      // كالدالة في 20261128100000: الحذف ثم الكتابة في معاملة واحدة؛ كتابة غير معروفة ترمي قبل أي أثر
      if ((args.p_writes || []).some((w: any) => !['open', 'complete', 'skip'].includes(w.action) || !w.stage_key)) return { data: null, error: { code: '22023', message: 'apply_stage_move: bad write' } };
      const rows = (tables.participant_stage_overrides ||= []);
      const same = (o: Row, k: string) => o.participant_id === args.p_participant && o.program_id === args.p_program && o.stage_key === k;
      tables.participant_stage_overrides = rows.filter((o) => !(args.p_clears || []).some((k: string) => same(o, k)));
      for (const w of args.p_writes || []) {
        tables.participant_stage_overrides = tables.participant_stage_overrides.filter((o) => !same(o, w.stage_key));
        tables.participant_stage_overrides.push({ participant_id: args.p_participant, program_id: args.p_program, stage_key: w.stage_key, action: w.action, note: args.p_note ? String(args.p_note).slice(0, 1000) : null, by_email: args.p_by, created_at: new Date().toISOString() });
      }
      writes.push({ table: 'participant_stage_overrides', kind: 'upsert', ids: [args.p_participant] });
      return { data: (args.p_writes || []).length, error: null };
    }
    if (name === 'workshop_days_apply') {
      // كالدالة في 20261201500000: الخطة كلها أو لا شيء (نسخة تُعاد عند أي خطأ)، والفهرس الفريد على الدفعة والنشاط والمجموعة
      // (الفارغة معرّف صفري واحد) والمفتاح، ويوم خارج الدفعة أو النشاط أو المجموعة يرمي P0002
      const keep = structuredClone(tables.workshop_sessions || []);
      const rows = (tables.workshop_sessions ||= []);
      const fail = (code: string, message: string) => { tables.workshop_sessions = keep; return { data: null, error: { code, message } }; };
      const ukey = (r: Row) => `${r.cohort_id}|${r.requirement_id}|${r.group_id || '0'}|${r.day_key}`;
      const ids: string[] = [];
      let n = 0;
      for (const o of args.p_ops || []) {
        const d = o.day || {};
        if (o.op === 'create') {
          if (!args.p_requirement || !d.day_key || !o.secret) return fail('22023', 'workshop_days_apply: create needs requirement, day_key and secret');
          const row: Row = { id: crypto.randomUUID(), requirement_id: args.p_requirement, cohort_id: args.p_cohort, group_id: args.p_group, active: true, secret: o.secret,
            title_ar: d.title_ar ?? null, starts_at: d.starts_at ?? null, ends_at: d.ends_at ?? null, mode: d.mode || 'in_person', join_url: d.join_url ?? null,
            location_ar: d.location_ar ?? null, capacity: d.capacity ?? null, expert_id: d.expert_id ?? null, day_key: d.day_key, day_goal_ar: d.day_goal_ar ?? null, created_at: new Date().toISOString() };
          if (rows.some((r) => r.day_key && ukey(r) === ukey(row))) return fail('23505', 'duplicate key value violates unique constraint "workshop_sessions_day_uidx"');
          tables.workshop_sessions.push(row);
          ids.push(row.id);
        } else if (o.op === 'update' || o.op === 'cancel') {
          const r = tables.workshop_sessions.find((x) => x.id === o.id && x.cohort_id === args.p_cohort && x.day_key
            && (!args.p_requirement || x.requirement_id === args.p_requirement) && (!args.p_group || x.group_id === args.p_group));
          if (!r) return fail('P0002', `workshop_days_apply: day ${o.id} outside cohort`);
          const fields = ['title_ar', 'starts_at', 'ends_at', 'mode', 'join_url', 'location_ar', 'capacity', 'expert_id', 'day_goal_ar', 'day_moved_from', 'active'];
          for (const k of fields) if (k in d) r[k] = d[k];
          if (o.op === 'cancel') r.active = false;
          ids.push(r.id);
        } else if (o.op !== 'keep') return fail('22023', `workshop_days_apply: bad op ${o.op}`);
        else continue;
        n++;
      }
      writes.push({ table: 'workshop_sessions', kind: 'upsert', ids });
      return { data: n, error: null };
    }
    if (name === 'workshop_days_apply_many') {
      // كالدالة في 20261222110000: الكاتب نفسه لكل نشاط ومجموعة، وأي عنصر يفشل يعيد الجدول كما كان
      const keep = structuredClone(tables.workshop_sessions || []);
      return (async () => {
        let n = 0;
        for (const x of args.p_sets || []) {
          const r: any = !x.requirement || !x.group ? { data: null, error: { code: '22023', message: 'workshop_days_apply_many: requirement and group required' } }
            : await rpc('workshop_days_apply', { p_cohort: args.p_cohort, p_requirement: x.requirement, p_group: x.group, p_ops: x.ops });
          if (r.error) { tables.workshop_sessions = keep; return { data: null, error: r.error }; }
          n += Number(r.data) || 0;
        }
        return { data: n, error: null };
      })() as any;
    }
    if (name === 'redeem_and_link_sponsor_code') {
      // كالدالة في 20261128100000: الاستهلاك (محاكاة الاختبار لـredeem_sponsor_code) ثم الربط، وتعذّر الربط يلغي الاستهلاك
      const keep = { codes: structuredClone(tables.sponsor_codes || []), uses: structuredClone(tables.sponsor_code_uses || []) };
      const r = opts.rpc?.('redeem_sponsor_code', args, tables);
      if (!r) return { data: null, error: { code: 'PGRST202', message: 'rpc redeem_and_link_sponsor_code not faked' } };
      if (r.error) return r;
      const row: any = Array.isArray(r.data) ? r.data[0] : r.data;
      if (row?.reason !== 'ok') return r;
      const p = (tables.participants || []).find((x) => x.id === args.p_participant);
      if (!p || p.organization_id) {
        tables.sponsor_codes = keep.codes; tables.sponsor_code_uses = keep.uses;
        return { data: null, error: { code: 'P0005', message: 'redeem_and_link_sponsor_code: participant already linked' } };
      }
      Object.assign(p, { organization_id: row.org_id, org_via: 'link' });
      writes.push({ table: 'participants', kind: 'update', ids: [p.id] });
      return r;
    }
    if (name === 'erasure_purge') {
      // كالدالة في 20261116160000: الطلب القائم أولًا، ثم الدفعة المعلّقة، ثم الإغلاق وسجل الدفع والشهادات والصف
      const req = (tables.erasure_requests || []).find((r) => r.id === args.p_request && r.participant_id === args.p_participant && r.status === 'pending');
      if (!req) return { data: null, error: { code: 'P0003', message: 'erasure_purge: request not pending' } };
      const pays = () => (tables.payments || []).filter((x) => x.participant_id === args.p_participant);
      if (pays().some((x) => x.status === 'pending')) return { data: null, error: { code: 'P0004', message: 'erasure_purge: pending payment' } };
      const hit = (tables.participants || []).filter((r) => r.id === args.p_participant && !r.is_demo);
      if (!hit.length) return { data: null, error: { code: 'P0002', message: 'erasure_purge: participant not found' } };
      Object.assign(req, { status: 'done', decided_at: new Date().toISOString(), decided_by: args.p_by, email_hash: args.p_email_hash, reason: null });
      writes.push({ table: 'erasure_requests', kind: 'update', ids: [req.id] });
      if (tables.payments) tables.payments = tables.payments.filter((x) => !(x.participant_id === args.p_participant && ['failed', 'expired'].includes(x.status)));
      for (const x of pays()) Object.assign(x, { customer_name: null, note: null, admin_note: null });
      writes.push({ table: 'certificates', kind: 'delete', ids: (tables.certificates || []).filter((c) => c.participant_id === args.p_participant).map((c) => c.id) });
      tables.certificates = (tables.certificates || []).filter((c) => c.participant_id !== args.p_participant);
      writes.push({ table: 'participants', kind: 'delete', ids: hit.map((r) => r.id) });
      tables.participants = tables.participants.filter((r) => !hit.includes(r));
      opts.onDelete?.('participants', hit, tables);
      return { data: 1, error: null };
    }
    // الإلحاق الذري (20261128160000) غير محاكى افتراضيًا: يُقرأ كما قبل الترحيل (لا دالة)، فلا يغيّر اختبارًا لا يعنيه
    // دوال المقعد الواحد (20261212160000): غائبة افتراضيًا فيعود العدّ إلى الإعفاءات الحية كما قبل الترحيل
    if (['org_seats_used_all', 'org_seats_used', 'org_seat_holders', 'holds_seat', 'cohort_has_room', 'promote_from_platform'].includes(name)) return { data: null, error: { code: 'PGRST202', message: `rpc ${name} not faked` } };
    if (name === 'place_participant') return { data: null, error: { code: 'PGRST202', message: 'rpc place_participant not faked' } };
    // والنقل الذري (20261129240000) كذلك: غيابه يُقرأ كما قبل الترحيل، ومحاكاته في org_transfer_test.ts بدلالتها
    // بلا محاكاة: أرشفة المبادرة بخطواتها قبل الترحيل
    if (name === 'archive_initiative') return { data: null, error: { code: 'PGRST202', message: 'rpc archive_initiative not faked' } };
    if (name === 'transfer_participant') return { data: null, error: { code: 'PGRST202', message: 'rpc transfer_participant not faked' } };
    return { data: null, error: { message: `rpc ${name} not faked` } };
  });
  const saved = { from: (db as any).from, schema: (db as any).schema, rpc: (db as any).rpc };
  Object.assign(db as any, { from, rpc, schema: () => ({ from, rpc }) });
  return { tables, writes, stats, restore: () => { Object.assign(db as any, saved); } };
}

// الشبكة محاكاة: Resend يقبل (أو يرفض بحالته)، والرابط وسلاك يُسجَّلان ولا يخرج طلب حقيقي
export async function withNet<T>(fn: (calls: { url: string; body: any }[]) => Promise<T>, { resendStatus = 200, hookStatus = 200 } = {}) {
  const real = globalThis.fetch;
  const calls: { url: string; body: any }[] = [];
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    let body: any = null;
    try { body = init?.body ? JSON.parse(String(init.body)) : null; } catch { body = String(init?.body); }
    calls.push({ url: String(url), body });
    if (String(url).includes('resend.com')) return Promise.resolve(new Response(resendStatus === 200 ? '{"id":"re_1"}' : '{"message":"down"}', { status: resendStatus }));
    return Promise.resolve(new Response('ok', { status: hookStatus }));
  }) as typeof fetch;
  try { return await fn(calls); } finally { globalThis.fetch = real; }
}
export const resendCalls = (calls: { url: string; body: any }[]) => calls.filter((c) => c.url.includes('resend.com'));
export const hoursAgo = (h: number, now = Date.now()) => new Date(now - h * 36e5).toISOString();

// عالم الاختبار كما بعد ترحيل 20261129230000 (تصور المرحلة 4): كل عضو جهة قائم بلا إلحاق يُلحق بدفعة جهته الجارية، بقاعدة
// place_participant نفسها (orgCurrentCohort). الدفعة إلحاق صريح لا استنتاج بالجهة، فالعالم المصطنع يحمل الإلحاق كما تحمله القاعدة
export function placeOrgMembers<T extends Record<string, Row[]>>(tables: T): T {
  const t = tables as Record<string, Row[]>;
  t.enrollments ||= [];
  const has = new Set(t.enrollments.filter((e) => e.status !== 'withdrawn').map((e) => e.participant_id));
  for (const p of t.participants || []) {
    if (!p.organization_id || p.is_demo || has.has(p.id)) continue;
    const c = orgCurrentCohort(t.cohorts || [], p.organization_id);
    if (c) t.enrollments.push({ participant_id: p.id, cohort_id: c.id, status: 'active', created_at: '2026-10-01T00:00:00Z' });
  }
  return tables;
}
