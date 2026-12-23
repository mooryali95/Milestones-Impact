// @vitest-environment jsdom
// شهادة ومبادرة لكل برنامج (المرحلة 1): ترحيل 20261223120000 على البنية المرجعية في PGlite (الفهرس والدمج)، ونسخة بيانات المشارك
// من مبادراته السابقة، وقسم «مبادرات سابقة» في ملفه.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it } from 'vitest';
import { exportable, scrubRow } from '../../supabase/functions/leaders-api/privacy.js';
import { PreviousInitiatives } from './screens/PersonFile.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = '20261223120000_leaders_certificate_per_program';
const MIG = read(`supabase/migrations/${NAME}.sql`);
const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = U(1), B = U(2), KEEP = U(11), DUP = U(12);
const cert = (serial, pid, program) => `insert into leaders.certificates (serial, participant_id, snapshot, signature) values ('${serial}', '${pid}', '${JSON.stringify(program ? { program_id: program } : {})}', 's')`;

describe(`ترحيل ${NAME}`, { timeout: 120000 }, () => {
  it('سارية لكل برنامج، والدمج يستبدل سارية البرنامج نفسه وحدها، وآمن لإعادة التشغيل', async () => {
    const d = new PGlite();
    await d.exec(SUPABASE); await d.exec(read('supabase/schema/baseline.sql'));
    // حالة الإنتاج قبله: الفهرس على المشارك وحده، ولو التقط المخطط المرجعي الترحيل
    await d.exec(`drop index leaders.certificates_one_valid; create unique index certificates_one_valid on leaders.certificates (participant_id) where status = 'valid';
      insert into leaders.programs (id, name, is_default) values ('${A}', 'أ', false), ('${B}', 'ب', false);
      insert into leaders.participants (id, email, full_name, status) values ('${KEEP}', 'k@example.test', 'باقٍ', 'enrolled'), ('${DUP}', 'd@example.test', 'مكرر', 'enrolled');`);
    await d.exec(cert('MI-LDR-2026-AAAAAA', KEEP, A));
    await expect(d.exec(cert('MI-LDR-2026-BBBBBB', KEEP, B))).rejects.toThrow(/certificates_one_valid/);
    await d.exec(MIG); await d.exec(MIG);
    await expect(d.exec(cert('MI-LDR-2026-CCCCCC', KEEP, A))).rejects.toThrow(/certificates_one_valid/);
    await d.exec(cert('MI-LDR-2026-DDDDDD', DUP, A)); await d.exec(cert('MI-LDR-2026-EEEEEE', DUP, B)); await d.exec(cert('MI-LDR-2026-FFFFFF', DUP, null));
    await expect(d.exec(cert('MI-LDR-2026-GGGGGG', DUP, null))).rejects.toThrow(/certificates_one_valid/);
    await d.query(`select leaders.merge_participants('${KEEP}', '${DUP}', 'test')`);
    const { rows } = await d.query('select serial, status, participant_id from leaders.certificates order by serial');
    expect(rows.map((r) => [r.serial.slice(-6), r.status, r.participant_id === KEEP])).toEqual([['AAAAAA', 'valid', true], ['DDDDDD', 'replaced', true], ['EEEEEE', 'valid', true], ['FFFFFF', 'replaced', true]]);
    await d.close();
  });
  // القديمة بلا program_id: برنامجها من ختاميها الناجح قبل إصدارها، ثم من إلحاقها يومها، كما يشتقه الخادم
  it('دمج حساب بشهادة قديمة بلا برنامج: تُستبدل إن كانت للبرنامج نفسه، وتبقى إن كانت لبرنامج آخر', async () => {
    const d = new PGlite();
    await d.exec(SUPABASE); await d.exec(read('supabase/schema/baseline.sql')); await d.exec(MIG);
    await d.exec(`insert into leaders.programs (id, name, is_default) values ('${A}', 'أ', false), ('${B}', 'ب', false);
      insert into leaders.cohorts (id, name, program_id) values ('${U(21)}', 'أ', '${A}'), ('${U(22)}', 'ب', '${B}');`);
    const run = async (n, keepProgram, facts) => {
      const [k, dup] = [U(100 + n), U(200 + n)];
      await d.exec(`insert into leaders.participants (id, email, full_name, status) values ('${k}', 'k${n}@example.test', 'باقٍ', 'enrolled'), ('${dup}', 'd${n}@example.test', 'مكرر', 'enrolled');`);
      await d.exec(cert(`MI-LDR-2026-KKKKK${n}`, k, keepProgram)); await d.exec(cert(`MI-LDR-2026-LLLLL${n}`, dup, null));
      await d.exec(`update leaders.certificates set issued_at = '2026-06-01' where participant_id in ('${k}', '${dup}')`);
      await d.exec(facts(dup));
      await d.query(`select leaders.merge_participants('${k}', '${dup}', 'test')`);
      return (await d.query(`select status from leaders.certificates where serial = 'MI-LDR-2026-LLLLL${n}'`)).rows[0].status;
    };
    const passed = (program, at) => (p) => `insert into leaders.final_evaluations (participant_id, program_id, status, decision, decided_at) values ('${p}', '${program}', 'approved', 'pass', '${at}');`;
    const enrolled = (cohort, at) => (p) => `insert into leaders.enrollments (participant_id, cohort_id, status, created_at) values ('${p}', '${cohort}', 'withdrawn', '${at}');`;
    expect(await run(1, A, passed(A, '2026-05-01'))).toBe('replaced');
    expect(await run(2, B, passed(A, '2026-05-01'))).toBe('valid');
    // ختامي بعد إصدارها لا يقول شيئًا عنها، فيُقرأ إلحاقها
    expect(await run(3, A, (p) => passed(B, '2026-09-01')(p) + enrolled(U(21), '2026-02-01')(p))).toBe('replaced');
    expect(await run(4, B, enrolled(U(21), '2026-02-01'))).toBe('valid');
    await d.close();
  });
  it('دالة الدمج منسوخة من آخر تعريف لها بلا تغيير سوى شرط الشهادة وتعليقه', () => {
    const body = (s) => s.slice(s.indexOf('create or replace function leaders.merge_participants('), s.indexOf('end $f$;', s.indexOf('create or replace function leaders.merge_participants(')));
    // ما قبل اختيار شهادات المكرر وما بعده حرفًا بحرف
    const around = (s) => [s.slice(0, s.indexOf('  -- الشهادة لا تُحذف')), s.slice(s.indexOf("    perform leaders.merge_note_set(mid, 'leaders.certificates', 'status'"))];
    const before = body(read('supabase/migrations/20261209100000_leaders_participants_merged_into.sql')), after = body(MIG);
    expect(around(before).every((x) => x.length > 500)).toBe(true);
    expect(around(after)).toEqual(around(before));
  });
});

describe('نسخة بيانات المشارك: مبادراته السابقة', () => {
  const row = { id: 'r1', participant_id: 'p1', reset_by: 'admin@example.sa', counts: {}, archived: {
    context: { reason: 'new_program', program_name: 'برنامج أ', cohort_name: 'دفعة الربيع', final: { score: 88 } },
    capstone: { status: 'approved', snapshot: { meta: {} }, sponsor_token_hash: 'سر', approved_by: 'advisor@example.sa' },
    submissions: [{ answers: { title: 'س' } }], capstone_updates: [{ period: '2026-07', verify_token_hash: 'سر' }],
    capstone_assessments: [{ note: 'داخلي' }], capstone_versions: [{ version: 1 }], capstone_shares: [{ token_hash: 'سر', to_email: 'x' }],
  } };
  it('تخرج مبادرة البرنامج السابق بحجب جداولها، ولا يخرج أرشيف تصفير الإدارة', () => {
    expect(exportable('capstone_resets', row)).toBe(true);
    expect(exportable('capstone_resets', { ...row, archived: { capstone: {} } })).toBe(false);
    const out = scrubRow('capstone_resets', row);
    expect(out.archived.context).toEqual({ program: 'برنامج أ', cohort: 'دفعة الربيع' });
    expect(out.archived.submissions).toEqual([{ answers: { title: 'س' } }]);
    expect(Object.keys(out.archived).sort()).toEqual(['capstone', 'capstone_shares', 'capstone_updates', 'context', 'submissions']);
    expect(JSON.stringify(out)).not.toMatch(/سر|advisor@|admin@|داخلي/);
  });
});

describe('«مبادرات سابقة» في ملف المشارك', () => {
  let host, r;
  const mount = (list) => { host = document.createElement('div'); document.body.append(host); r = createRoot(host); act(() => r.render(<PreviousInitiatives list={list} />)); };
  afterEach(() => { act(() => r.unmount()); host.remove(); });
  it('العنوان والبرنامج وتاريخ الاعتماد والدرجة، ولا قسم لمن لا سابقة له', () => {
    mount([{ id: '1', title: 'مكتب المشاريع', program: 'برنامج أ', cohort: null, status: 'approved', approved_at: '2026-05-20T00:00:00Z', score: 91 }, { id: '2', title: null, status: 'draft', score: null }]);
    const [first, second] = host.querySelectorAll('li');
    expect(first.textContent).toMatch(/مكتب المشاريع.*برنامج أ · اعتُمدت .* · الدرجة 91/);
    expect(second.textContent).toBe('بلا اسملم تُعتمد وثيقتها');
    act(() => r.render(<PreviousInitiatives list={[]} />));
    expect(host.innerHTML).toBe('');
  });
});
