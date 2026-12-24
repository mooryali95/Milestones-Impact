// @vitest-environment node
// حارس السجل العلني: ما يطبعه migrate.yml من القاعدة الحية (فحوص scripts/db/verify-*.sql وأخطاء Postgres) لا يحمل شخصًا.
// ثلاثة وجوه: التحليل الساكن لكل ملف (verify-exposure.mjs)، والحجب قبل الطباعة (public-log.mjs)، وتشغيل الملفات كلها على
// البنية المرجعية ببيانات مصنوعة مميزة فلا تظهر قيمة منها في أي ناتج.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { HIDDEN, redact, redactDetail, redactError } from '../db/public-log.mjs';
import { checksOf, exposures, isReadQuery, outputColumns } from '../db/verify-exposure.mjs';
import { committed, PRELUDE } from '../db/local-db.mjs';

const ROOT = join(__dirname, '../..');
const FILES = readdirSync(join(ROOT, 'scripts/db')).filter((f) => /^verify-.*\.sql$/.test(f)).sort();
const read = (f) => readFileSync(join(ROOT, 'scripts/db', f), 'utf8');

describe('ملفات الفحص لا تطبع بيانات شخصية (المستودع علني وسجل migrate.yml يقرؤه أي أحد)', () => {
  it('الملفات موجودة', () => expect(FILES.length).toBeGreaterThan(30));
  it.each(FILES)('%s', (f) => {
    const found = exposures(read(f));
    expect(found, `scripts/db/${f} يطبع بيانات شخصية في سجل علني:\n${found.join('\n')}\nالحل: اطبع عددًا أو معرّفًا مختصرًا، والعمود الشخصي يبقى للشرط والربط وحدهما. وإن كان العمود رمزًا ثابتًا لا يكتبه شخص فأضفه إلى OPEN في scripts/db/verify-exposure.mjs`).toEqual([]);
  });
  it('كل فحص يقبله السير: استعلام قراءة بلا كلمة كتابة ولو داخل نص', () => {
    const refused = FILES.flatMap((f) => checksOf(read(f)).filter((c) => !isReadQuery(c.sql)).map((c) => `${f}: ${c.title}`));
    expect(refused).toEqual([]);
    expect(isReadQuery('select 1; drop table x')).toBe(false);
    expect(isReadQuery('delete from x')).toBe(false);
  });
  it('لا بريد حقيقيًا ولا هاتف في نص الملفات نفسها', () => {
    for (const f of FILES) expect(redact(read(f)).hidden, `scripts/db/${f}: فيه ما يشبه بريدًا أو هاتفًا`).toBe(0);
  });
});

const P = 'leaders.participants';
describe('التحليل الساكن يمسك العمود الشخصي أيًا كان طريقه إلى الناتج', () => {
  it.each([
    ['مباشرة', `select true as ok, full_name as detail from ${P}`, `${P}.full_name`],
    ['string_agg باسم بديل', `select true as ok, coalesce(string_agg(p.id::text || ' · ' || p.full_name, ' | ' order by p.id), 'لا أحد') as detail from ${P} p`, `${P}.full_name`],
    ['بريد مقنَّع', `select true as ok, string_agg(left(split_part(p.email, '@', 1), 3) || '…@' || split_part(p.email, '@', 2), ' | ') as detail from ${P} p`, `${P}.email`],
    ['ذيل هاتف', `select true as ok, string_agg(right(p.phone, 4), ' ') as detail from ${P} p`, `${P}.phone`],
    ['عبر with باسم آخر', `with a as (select id, full_name as label from ${P}), b as (select label || '!' as x from a) select true as ok, string_agg(x, ' | ') as detail from b`, `${P}.full_name`],
    ['عبر * في with', `with a as (select p.* from ${P} p where p.is_test) select true as ok, string_agg(a.job_title, ' | ') as detail from a`, `${P}.job_title`],
    ['استعلام فرعي في from', `select true as ok, string_agg(x.n, ' ') as detail from (select btrim(full_name) n from ${P}) x`, `${P}.full_name`],
    ['استعلام فرعي في القيمة', `select true as ok, 'أول=' || (select p.email from ${P} p limit 1) as detail`, `${P}.email`],
    ['ناتج case', `select true as ok, string_agg(case when p.is_test then 'اختبار' else p.full_name end, ' ') as detail from ${P} p`, `${P}.full_name`],
    ['الصف كله json', `select true as ok, string_agg(to_jsonb(p)::text, ' ') as detail from ${P} p`, `${P}.*`],
    ['مفتاح من صف json', `select true as ok, string_agg(to_jsonb(p)->>'phone', ' ') as detail from ${P} p`, `${P}.phone`],
    ['سجل التدقيق كله', `select true as ok, string_agg(a.after::text, ' ') as detail from leaders.audit_log a`, 'leaders.audit_log.after'],
    ['مفتاح مفتوح النص منه', `select true as ok, string_agg(a.after->>'reason', ' ') as detail from leaders.audit_log a`, "leaders.audit_log.after->>'reason'"],
    ['إجابة كتبها المشارك', `select true as ok, string_agg(distinct s.answers->>'reality', ' ') as detail from leaders.model_submissions s`, 'leaders.model_submissions.answers'],
    ['lateral', `select true as ok, string_agg(e.v, ' ') as detail from leaders.model_submissions s, jsonb_each_text(s.answers) e(k, v)`, 'leaders.model_submissions.answers'],
    ['فرع من union', `select true as ok, x as detail from (select 'أ' as x union all select email from ${P}) u`, `${P}.email`],
    ['فاعل السجل', `select true as ok, max(actor) as detail from leaders.audit_log`, 'leaders.audit_log.actor'],
    ['بصمة تُعكس', `select true as ok, string_agg(md5(phone), ' ') as detail from ${P}`, `${P}.phone`],
    ['وقت دخول شخص', `select true as ok, string_agg(to_char(p.last_login_at, 'MM-DD'), ' ') as detail from ${P} p`, `${P}.last_login_at`],
    ['عمود جديد لم يُصنَّف', `select true as ok, string_agg(p.some_new_column, ' ') as detail from ${P} p`, `${P}.some_new_column`],
    ['اسم الجهة والدفعة', `select true as ok, string_agg(o.name || c.name, ' ') as detail from leaders.organizations o join leaders.cohorts c on c.organization_id = o.id`, 'leaders.cohorts.name'],
    ['لصق بعد مطابقة نمط', `select true as ok, 'أ' ~ 'ب' || p.full_name as detail from ${P} p`, `${P}.full_name`],
    ['استعلام داخل نص', `select true as ok, query_to_xml('select email from ${P}', true, true, '')::text as detail`, 'استعلام داخل نص'],
    ['من عدّل المحتوى', `select true as ok, string_agg(v.published_by, ' ') as detail from leaders.program_versions v`, 'leaders.program_versions.published_by'],
  ])('%s', (_, sql, column) => {
    const found = exposures(sql);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(column);
    expect(found[0]).toMatch(/^العمود «.+» يطبع .+ في سجل علني: اطبع عددًا أو معرّفًا/);
  });

  it.each([['leaders.sponsor_codes', 'code'], ['leaders.hall_sessions', 'code'], ['leaders.workshop_commitments', 'action'], ['leaders.idempotency_keys', 'key'], ['public.admin_audit_log', 'target_id']])(
    'رمز يفتح شيئًا أو نص مشارك باسم عمود بريء: %s.%s', (table, col) => {
      expect(exposures(`select false as ok, string_agg(${col}, ', ') as detail from ${table}`).join()).toContain(`${table}.${col}`);
      expect(exposures(`select true as ok, count(*)::text as detail from ${table} where ${col} is null`)).toEqual([]);
    });

  it('ما لا يُفهم يُرفض ولا يمر، واسم عمود شخصي في الناتج يُرفض ولو كان عددًا', () => {
    expect(exposures('table leaders.participants')[0]).toMatch(/تعذّر تحليل الاستعلام/);
    expect(exposures(`select count(*) as email from ${P}`)[0]).toMatch(/باسم حقل شخصي/);
  });

  it.each([
    ['في الشرط والربط والتجميع', `select count(*) = 0 as ok, 'مكرر=' || count(*) as detail from (select lower(email) e from ${P} where full_name <> '' group by 1 having count(*) > 1) x`],
    ['المقارنة تخرج منطقًا', `select true as ok, string_agg(p.id::text || ' ' || (lower(p.email) = lower(e.email))::text, ' ') as detail from ${P} p join leaders.experts e on e.email = p.email`],
    ['عدّ داخل نص', `select true as ok, 'صفوف=' || (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from leaders.%I where %I::text like %L', 'participants', 'full_name', 'x'), false, true, '')))[1]::text as detail`],
    ['العد بشرط', `select true as ok, 'بلا هاتف=' || count(*) filter (where p.phone is null) as detail from ${P} p`],
    ['معرّف ورمز وتاريخ', `select true as ok, string_agg(left(p.id::text, 8) || ' ' || p.status || ' ' || to_char(p.created_at, 'MM-DD'), ' | ') as detail from ${P} p`],
    ['مفتاح مسمى من السجل', `select true as ok, string_agg(a.after->>'expert_id', ' ') as detail from leaders.audit_log a`],
    ['محتوى البرنامج', `select true as ok, string_agg(p.name || s.title_ar, ' ') as detail from leaders.programs p join leaders.journey_stages s on s.program_id = p.id`],
  ])('يقبل: %s', (_, sql) => expect(exposures(sql)).toEqual([]));

  it('يفرق نص المحتوى عن الرمز، فيُعرف أي ناتج تُقارن كلماته بنص الفحص', () => {
    const text = (sql) => outputColumns(sql).find((c) => c.name === 'detail').text;
    expect(text('select true as ok, string_agg(m.title_ar, \' \') as detail from leaders.learning_models m')).toBe(true);
    expect(text(`select true as ok, string_agg(p.status, ' ') as detail from ${P} p`)).toBe(false);
  });
});

describe('الحجب قبل الطباعة', () => {
  it.each(['a.b+c@host.com', 'abc…@host.co.uk', '+966 50 123 4567', '00966501234567', '966501234567', '0501234567', '٠٥٠١٢٣٤٥٦٧', '055-123-4567', '10.20.30.40', '2001:db8:1:2:3:4:5:6', '2001:db8::1:2'])('يحجب %s', (v) => {
    const r = redact(`قبل ${v} بعد`);
    expect(r).toEqual({ text: `قبل ${HIDDEN} بعد`, hidden: 1 });
  });
  it.each(['20261212160000_leaders_platform_promotion', '00000000-0000-4000-8000-000000000001', '05123456-7890-4123-8567-966123456789', '2026-11-17 03:45', 'chunk@a1b2c3', 'ledger=1204 · 98765432 صف', 'x::date', 'v3.1 · 12:30:45'])('ولا يمس %s', (v) => {
    expect(redact(v)).toEqual({ text: v, hidden: 0 });
  });

  it('الناتج: كلمة أو اسم ليس من نص الفحص يُحجب ولو باسم عمود بريء، والرموز تبقى', () => {
    const sql = `-- نورة\nselect true as ok, 'مشاركون=' || count(*) || ' · الحالة ' || x as detail from t`;
    expect(redactDetail('مشاركون=3 · الحالة نورة القحطاني', sql)).toEqual({ text: `مشاركون=3 · الحالة ${HIDDEN}`, hidden: 1 });
    expect(redactDetail('مشاركون=3 · الحالة Sara Ahmed', sql).text).toBe(`مشاركون=3 · الحالة ${HIDDEN}`);
    expect(redactDetail('مشاركون=3 · الحالة sara ahmed', sql).text).toBe(`مشاركون=3 · الحالة ${HIDDEN}`);
    expect(redactDetail('مشاركون=3 · الحالة enrolled · C-MEET · M2I3L2 · expert-request.offered', sql).hidden).toBe(0);
    expect(redactDetail('التدريب العملي a@b.co', sql, { content: true })).toEqual({ text: `التدريب العملي ${HIDDEN}`, hidden: 1 });
  });

  it('خطأ Postgres: قيم الصف تُحجب، والرمز والقيد وأسماء الأعمدة تبقى', () => {
    const api = (m) => JSON.stringify({ message: `Failed to run sql query: ERROR:  ${m}` });
    const dup = redactError(api('23505: duplicate key value violates unique constraint "participants_email_uniq"\nDETAIL:  Key (lower(email), full_name)=(sara@host.com, سارة (أ)) already exists.\n'));
    expect(dup).toContain('23505: duplicate key value violates unique constraint \\"participants_email_uniq\\"');
    expect(dup).toContain(`Key (lower(email), full_name)=(${HIDDEN}) already exists`);
    expect(dup).not.toMatch(/sara|host|سارة/);
    // قيمة فيها سطور، وصف كامل، وسطر COPY، وأمر ديناميكي، ونوع خاطئ
    for (const m of ['23514: new row for relation "participants" violates check constraint "c"\nDETAIL:  Failing row contains (1, Sara\nAhmed, ملاحظة).\n',
      '22P02: invalid input syntax for type uuid: "Sara Ahmed"', '22003: value "Sara Ahmed" is out of range for type integer',
      '22P02: x\nCONTEXT:  COPY participants, line 3: "1,Sara Ahmed"', '42601: x\nCONTEXT:  SQL statement "update t set n = \'Sara Ahmed\'"\nPL/pgSQL function f() line 3 at EXECUTE',
      '22P02: x\nDETAIL:  Token "Sara Ahmed" is invalid.\nHINT:  y']) {
      for (const shape of [api(m), m]) expect(redactError(shape), shape).not.toMatch(/Sara|Ahmed|ملاحظة/);
      expect(redactError(api(m))).toMatch(/^\{"message":"Failed to run sql query: ERROR: {2}\d/);
    }
    // قيمة صف في سطر JSON، وأمر ديناميكي فشل تركيبه (LINE وQUERY والكلمة بعد near)، واسم لاتيني في رسالة raise. نصوص أخطاء حقيقية
    const dyn = "do $$ begin execute 'update p set full_name = '''||r.full_name||''' whre id=1'; end $$";
    const q = "update p set full_name = 'Khalid Alharbi says his manager Sara is unfair' whre id=1";
    for (const [m, keep] of [
      ['22P02: invalid input syntax for type json\nDETAIL:  Token "Khalid" is invalid.\nCONTEXT:  JSON data, line 1: {"name": Khalid Alharbi...\nPL/pgSQL function f() line 3 at EXECUTE\n', ['JSON data, line 1:', 'PL/pgSQL function f() line 3 at EXECUTE']],
      [`42601: syntax error at or near "whre"\nLINE 1: ${q}\n                    ^\nQUERY:  ${q}\nCONTEXT:  PL/pgSQL function f() line 3 at EXECUTE\n`, ['near', 'whre', 'LINE 1:', 'QUERY:', 'PL/pgSQL function f() line 3 at EXECUTE']],
      ['42601: syntax error at or near "Khalid"\nLINE 1: update p set full_name = \'a\\nSara\', b = Khalid\n                    ^\nQUERY:  update p\n  set b = Khalid\nHINT: Sara\n', ['syntax error at or near', 'LINE 1:', 'QUERY:']],
      ['P0001: duplicate participant Khalid Alharbi\nDETAIL:  x\nCONTEXT:  PL/pgSQL function f() line 3 at RAISE\n', ['P0001:', 'duplicate participant', 'PL/pgSQL function f() line 3 at RAISE']],
    ]) {
      const sql = `${dyn} raise exception 'duplicate participant %'`;
      for (const shape of [api(m), m]) {
        const out = redactError(shape, sql);
        expect(out, shape).not.toMatch(/Khalid|Alharbi|Sara|unfair/);
        for (const k of keep) expect(out, shape).toContain(k);
      }
    }
    // وسطر من الأمر المرسل نفسه يبقى، ولو قصّته Postgres من طرفيه، فيُعرف موضع الخطأ
    const own = 'alter table leaders.x add colum "a" int;';
    expect(redactError(`42601: syntax error at or near "colum"\nLINE 1: ${own}\n          ^`, own)).toContain(`near "colum"\nLINE 1: ${own}`);
    expect(redactError(api('42601: syntax error at or near "colum"\nLINE 1: ...table leaders.x add colum "a" int...\n          ^'), own)).toContain('add colum \\"a\\" int...');
    // رسالة raise من الترحيل نفسه تبقى، والاسم المُدرج فيها يُحجب
    expect(redactError('P0001: تعذّر دمج نورة القحطاني', "raise exception 'تعذّر دمج %'")).toBe(`P0001: تعذّر دمج ${HIDDEN}`);
    // ما يقرؤه المشغّل بعدها لا يتغير
    // قيمة رُكّبت في أمر ديناميكي معرّفًا بلا اقتباس: تُحجب، واسم من الأمر المرسل يبقى
    const dynName = (name) => redactError(`42703: column "${name}" does not exist\nLINE 1: select ${name}\n               ^\nQUERY:  select ${name}\nCONTEXT:  PL/pgSQL function inline_code_block line 3 at EXECUTE`, 'do $$ begin execute x || track_key; end $$;');
    expect(dynName("khalid")).not.toContain('khalid');
    expect(dynName("track_key")).toContain('column "track_key" does not exist');
    for (const keep of ['42P01: relation "leaders.schema_migrations" does not exist', '55P03: canceling statement due to lock timeout', '42703: column "z" does not exist']) expect(redactError(keep)).toBe(keep);
  });
});

describe('apply-migration.mjs يطبّق الحارسين', () => {
  const dir = mkdtempSync(join(tmpdir(), 'verify-output-'));
  mkdirSync(join(dir, 'scripts/db'), { recursive: true });
  mkdirSync(join(dir, 'supabase/migrations'), { recursive: true });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  // القاعدة بديل محلي: كل طلب يرد بما نحدده، ويُطبع نصه على stderr بوسم فيُعرف ما أُرسل
  const run = (args, { status = 200, body }) => {
    const fake = `globalThis.fetch = async (_, o) => { console.error('SENT ' + JSON.parse(o.body).query.slice(0, 200).replace(/\\n/g, ' ')); const ledger = /schema_migrations/.test(o.body); return new Response(ledger ? '[]' : ${JSON.stringify(typeof body === 'string' ? body : JSON.stringify(body))}, { status: ledger ? 200 : ${status} }); };`;
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(fake)}`, join(ROOT, 'scripts/db/apply-migration.mjs'), ...args],
      { cwd: dir, encoding: 'utf8', env: { ...process.env, SUPABASE_ACCESS_TOKEN: 'x', NODE_OPTIONS: '' } });
    return { status: r.status, out: r.stdout + r.stderr, sent: (r.stderr.match(/^SENT/gm) || []).length };
  };
  const file = (sql) => { writeFileSync(join(dir, 'scripts/db/verify-x.sql'), sql); return ['--verify', 'scripts/db/verify-x.sql']; };

  it('فحص يصل ناتجه عمود شخصي لا يُرسل إلى القاعدة أصلًا', () => {
    const r = run(file(`-- 1) معاينة\nselect true as ok, string_agg(full_name, ' | ') as detail from ${P};\n`), { body: [{ ok: true, detail: 'نورة' }] });
    expect(r.status).toBe(1);
    expect(r.sent).toBe(0);
    expect(r.out).toContain(`لم يُشغَّل. العمود «detail» يطبع ${P}.full_name`);
    expect(r.out).not.toContain('نورة');
  });
  it('قيمة تسربت إلى الناتج تُحجب ويُسمّى عمودها، وحكم الفحص لا يتغير', () => {
    const r = run(file(`-- 1) عدد\nselect true as ok, 'العدد=' || count(*) as detail from ${P};\n`), { body: [{ ok: true, detail: 'العدد=2 نورة القحطاني sara@host.com', phone: '0501234567' }] });
    expect(r.status).toBe(0);
    expect(r.out).toContain('✓ 1) عدد');
    expect(r.out).toMatch(/::warning::1\) عدد: حُجب .* detail \(2 موضعًا\)، phone/);
    expect(r.out).not.toMatch(/نورة|sara|0501234567/);
  });
  it('خطأ القاعدة في الفحص وفي التطبيق بلا قيم الصف', () => {
    const body = JSON.stringify({ message: 'ERROR:  23505: duplicate key value violates unique constraint "u"\nDETAIL:  Key (email)=(sara@host.com) already exists.\n' });
    writeFileSync(join(dir, 'supabase/migrations/20261299000000_x.sql'), 'create table leaders.x (id int);');
    for (const args of [file('-- 1) عدد\nselect true as ok, count(*)::text as detail from leaders.programs;\n'), ['20261299000000_x']]) {
      const r = run(args, { status: 400, body });
      expect(r.status).toBe(1);
      expect(r.out).toContain('23505');
      expect(r.out).toContain(`Key (email)=(${HIDDEN}) already exists`);
      expect(r.out).not.toContain('sara');
    }
  });
  it('ملف بلا فحوص مرقمة يُرفض، وكان يقول «اجتازت الفحوص 0 كلها»', () => {
    const r = run(file('-- عنوان\nselect true as ok, 1::text as detail;\n'), { body: [] });
    expect(r.status).toBe(2);
    expect(r.out).toContain('لا فحص في');
  });
});

// كل فحص مرقم يُنفَّذ على البنية المرجعية ببيانات كل قيمة شخصية فيها كلمة مميزة: لا تظهر واحدة منها، ولا يحجب المشغّل شيئًا
// من ناتج سليم (وإلا فقد الفحص قيمته التشخيصية)
describe('الفحوص كلها على قاعدة محلية', { timeout: 180_000 }, () => {
  const U = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
  // هاتف واحد بحسابين (حال قبل الفهرس الفريد) لازم لمعاينة المكرر
  const SEED = `set session_replication_role = replica;
    drop index leaders.participants_phone_key_uniq;
    insert into leaders.programs (id, name, is_default) values ('${U(1)}', 'برنامج القادة', true);
    insert into leaders.program_versions (id, program_id, number, label, data) values ('${U(2)}', '${U(1)}', 1, 'v1', '{"stages":[],"requirements":[]}');
    insert into leaders.organizations (id, name, seats, contact_name, contact_email) values ('${U(3)}', 'منظمةسرية', 5, 'زعفران', 'zafaran@secret-host.test');
    insert into leaders.cohorts (id, name, program_id, program_version_id, organization_id, status, is_default, starts_on) values
      ('${U(4)}', 'دفعةسرية', '${U(1)}', null, '${U(3)}', 'running', false, '2026-11-01'), ('${U(5)}', 'العامةسرية', '${U(1)}', '${U(2)}', null, 'open', true, null);
    insert into leaders.participants (id, email, full_name, phone, status, is_test, organization_id, last_login_at, job_title) values
      ('${U(11)}', 'zafaran@secret-host.test', 'زعفران الياقوتي', '0501234567', 'enrolled', false, '${U(3)}', now(), 'وظيفةسرية'),
      ('${U(12)}', 'zafaran2@secret-host.test', 'زعفرانالياقوتي', '+966501234567', 'enrolled', false, '${U(3)}', null, null),
      ('${U(13)}', 'zafaran3@secret-host.test', 'زعفران الياقوتي', null, 'enrolled', true, null, null, null);
    insert into leaders.enrollments (participant_id, cohort_id, status) values ('${U(11)}', '${U(5)}', 'active'), ('${U(13)}', '${U(4)}', 'active');
    insert into leaders.cohort_placements (participant_id, cohort_id, source, outcome, actor) values ('${U(11)}', '${U(4)}', 'platform', 'placed', 'migration:20261128170000');
    insert into leaders.experts (id, email, full_name, status, roles) values ('${U(21)}', 'zafaran@secret-host.test', 'زعفران الياقوتي', 'active', '{advisor}');
    insert into leaders.expert_requests (id, participant_id, role, status, tried) values ('${U(22)}', '${U(11)}', 'advisor', 'unmatched', '{${U(21)}}');
    insert into leaders.app_settings (key, value) values ('fallback_advisor', '{"expert_id":"${U(21)}"}') on conflict (key) do update set value = excluded.value;
    insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, before, after) values
      ('admin', 'zafaran@secret-host.test', 'expert-request.offered', 'expert_requests', '${U(22)}', null, '{"expert_id":"${U(21)}","reason":"زعفران"}'),
      ('admin', 'zafaran@secret-host.test', 'cohort.save', 'cohorts', '${U(4)}', '{"capacity":5}', '{"capacity":9,"name":"دفعةسرية"}'),
      ('system', null, 'participant.duplicate_archived', 'participants', '${U(12)}', null, '{"kept_id":"${U(11)}"}');
    insert into leaders.client_events (kind, act, message, at) values ('error', 'x', 'زعفران is not a function', now());
    insert into leaders.learning_models (id, key, title_ar, fields, dimension) select '${U(31)}', 'initiative-charter', 'بطاقة المبادرة', '[{"key":"title","label":"الاسم"},{"key":"reality","options":["نعم"]}]', 'milestone'
      where not exists (select 1 from leaders.learning_models where key = 'initiative-charter');
    insert into leaders.model_submissions (id, participant_id, model_id, status, answers) select '${U(32)}', '${U(11)}', id, 'submitted', '{"reality":"زعفران","context":"وظيفةسرية"}' from leaders.learning_models where key = 'initiative-charter';
    insert into leaders.raters (participant_id, instrument_id, email, full_name, relation, token_hash, status, phase) values ('${U(11)}', '${U(9)}', 'zafaran@secret-host.test', 'زعفران', 'manager', 'x', 'submitted', 'post');
    set session_replication_role = origin;`;
  const SECRET = /زعفران|ياقوتي|سرية|zafaran|secret-host|501234567|4567/;

  it('لا قيمة شخصية في أي ناتج، ولا حجب لناتج سليم', async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite();
    await db.exec(PRELUDE);
    await db.exec('alter table auth.users add column encrypted_password text, add column last_sign_in_at timestamptz, add column created_at timestamptz;');
    await db.exec(committed());
    await db.exec(SEED);
    const ran = [], skipped = [];
    for (const f of FILES) {
      for (const c of checksOf(read(f))) {
        let rows;
        // ما يقرأ جدول نسخة أو دالة لا توجد في اللقطة لا يُنفَّذ هنا؛ والتحليل الساكن أعلاه يغطيه. أي خطأ آخر يُفشل
        // verify-issued.sql مكتوب ليُلصق في محرر SQL أيضًا، فآخره rollback
        try { rows = (await db.query(c.sql.replace(/;\s*rollback$/, ''))).rows; } catch (e) { if (!/^relation "leaders\.backup_[^"]*" does not exist$/.test(e.message)) throw new Error(`${f} ${c.title}: ${e.message}`); skipped.push(f); continue; }
        ran.push(f);
        const text = JSON.stringify(rows);
        expect(SECRET.test(text), `${f} ${c.title}: قيمة شخصية في الناتج`).toBe(false);
        if (rows[0]?.detail == null) continue;
        const r = redactDetail(rows[0].detail, c.sql, { content: outputColumns(c.sql).some((x) => x.name === 'detail' && x.text) });
        expect(r.hidden, `${f} ${c.title}: حُجب من ناتج سليم: ${r.text}`).toBe(0);
      }
    }
    expect(ran.length).toBeGreaterThan(100);
    expect(new Set(skipped).size).toBeLessThan(4);
    // والمعاينات التي كانت تطبع الأسماء ما زالت تشخّص بالمعرّف
    const detail = async (f, n) => (await db.query(checksOf(read(f))[n - 1].sql)).rows[0].detail;
    expect(await detail('verify-duplicate-people.sql', 1)).toMatch(/مجموعة 1 · 00000011 · هاتف مشترك=نعم .*دخل=نعم.*مجموعة 1 · 00000012/);
    expect(await detail('verify-cohortless.sql', 3)).toMatch(/00000012 → 00000004 \(دفعة الجهة الجارية\)/);
    expect(await detail('verify-expert-unmatched.sql', 3)).toMatch(/expert-request\.offered · خبير 00000021/);
    expect(await detail('verify-capacity-sources.sql', 2)).toContain('السعة 5→9');
    expect(await detail('verify-charter-binds.sql', 1)).toMatch(/بلا اسم=1: 00000011 \(submitted\)/);
    expect(await detail('verify-owner-cleanup.sql', 1)).toMatch(/roles=advisor \|\| participant=00000011 · test=false/);
    await db.close();
  });
});
