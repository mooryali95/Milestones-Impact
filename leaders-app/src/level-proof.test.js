// إثبات المستوى: قواعد القرار الخالصة (level-proof.js)، وترحيله 20261224140000 على البنية المرجعية كاملة في PGlite
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  answersMissing, cleanAnswers, drawSample, examHidden, PROOF_ASKS, PROOF_MAX, PROOF_MIN, PROOF_RUBRIC, proofForMe, proofForReader, proofOutcome, proofWork,
  provisionalLevel, TALK_REASON_AR, TALK_REASON_ME_AR, talkNeedsNote,
} from '../../supabase/functions/leaders-api/level-proof.js';
import { hideDocLevels } from '../../supabase/functions/leaders-api/blind-doc.js';
import { journeyLedger } from '../../supabase/functions/leaders-api/journey-ledger.js';
import { provisionalApproval } from '../../supabase/functions/leaders-api/journey.js';
import { approvalOf, DIMENSIONS, fieldsFor, handbookModulesFor, LEVELS } from '../../supabase/functions/leaders-api/logic.js';
import { canRequestRetake } from '../../supabase/functions/leaders-api/retake.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const [B, I, A] = LEVELS;

describe('قاعدة القرار', () => {
  it('المبدئي لا يتجاوز المتوسط، ولا يرفع أحدًا', () => {
    expect([B, I, A].map(provisionalLevel)).toEqual([B, I, I]);
  });
  it('كل صف من الجدول: التوافق يثبت، والأعلى يُعرض، والأدنى والاحترافي والعينة حديث', () => {
    const t = (exam, seen, sampled) => { const o = proofOutcome({ exam, read: seen, sampled }); return [o.status, o.level, o.reason]; };
    expect(t(B, B)).toEqual(['confirmed', B, null]);
    expect(t(I, I)).toEqual(['confirmed', I, null]);
    expect(t(B, I)).toEqual(['offer', I, null]);
    expect(t(I, B)).toEqual(['talk', null, 'below']);
    for (const l of LEVELS) { expect(t(A, l)).toEqual(['talk', null, 'advanced']); expect(t(l, A)).toEqual(['talk', null, 'advanced']); }
    expect(t(B, B, true)).toEqual(['talk', null, 'sample']);
    expect(t(B, I, true)).toEqual(['talk', null, 'sample']);
    expect(t(I, B, true)).toEqual(['talk', null, 'below']);
    expect(() => proofOutcome({ exam: 'x', read: B })).toThrow();
  });
  it('السبب المكتوب للاحترافي وللخفض عما بدأ به وحدهما', () => {
    expect([[I, A], [I, B], [I, I], [B, I], [B, A]].map(([f, t]) => talkNeedsNote(f, t))).toEqual([true, true, false, false, true]);
  });
  it('العينة واحد من عشرة', () => {
    expect([0, 0.0999, 0.1, 0.9].map((n) => drawSample(() => n))).toEqual([true, true, false, false]);
  });
});

describe('الإجابات', () => {
  const long = 'ا'.repeat(PROOF_MIN);
  it('الأطر المعروفة وحدها، بحد أعلى، والنسخة المجهولة عن مبادرته', () => {
    const c = cleanAnswers({ milestone: { variant: 'case', answer: ` ${long} ` }, impact: { variant: 'x', answer: 'ا'.repeat(PROOF_MAX + 9) }, leadership: 'نص', other: { answer: long } });
    expect(Object.keys(c)).toEqual(['milestone', 'impact']);
    expect(c.milestone).toEqual({ variant: 'case', answer: long });
    expect([c.impact.variant, c.impact.answer.length]).toEqual(['own', PROOF_MAX]);
    expect(answersMissing(c, DIMENSIONS)).toEqual(['leadership']);
    expect(cleanAnswers(null)).toEqual({});
  });
  it('لكل إطار سؤاله وحالته وسلمه، ولكل سبب نصاه', () => {
    for (const d of DIMENSIONS) { expect(Object.keys(PROOF_ASKS[d])).toEqual(['own', 'case']); expect(Object.keys(PROOF_RUBRIC[d])).toEqual(LEVELS); }
    expect(Object.keys(TALK_REASON_ME_AR)).toEqual(Object.keys(TALK_REASON_AR));
  });
});

describe('ما حول المستوى المبدئي', () => {
  it('وثيقة لم يُقرأ مستوى صاحبها: لا مستوى ولا علم فصل يفرّق التأسيسي عن غيره', () => {
    const doc = (s) => hideDocLevels({ meta: {}, sections: s }).sections;
    const low = doc([{ key: 'impact-report', title: 'أ', level: 'beginner', optional: true, later: true, deferred: true, opens_at: 'x', fields: [] }]);
    const mid = doc([{ key: 'impact-report', title: 'أ', level: 'intermediate', optional: false, closing: true, joins: 'z', fields: [] }]);
    expect(low).toEqual(mid);
    expect(low).toEqual([{ key: 'impact-report', title: 'أ', optional: false, closing: true, fields: [] }]);
  });
  it('عنوان الفصل واحد للجميع حتى يُقرأ مستوى صاحبه', () => {
    const t = (title) => hideDocLevels({ sections: [{ key: 'raid', title, fields: [] }] }).sections[0].title;
    expect(t('سجل المخاطر')).toBe(t('سجل المخاطر والافتراضات والاعتماديات'));
  });
  it('سؤال تعمق كتب فيه ثم تغيّر محوره: يبقى ظاهرًا غير مطلوب، ومن لم يكتب لا يراه', () => {
    const f = [{ key: 'a', type: 'text' }, { key: 't', type: 'text', track: true }];
    expect(fieldsFor(f, I, null, false, { t: 'نص' }).map((x) => [x.key, x.required, !!x.kept])).toEqual([['a', undefined, false], ['t', false, true]]);
    // تلميحه يقول «محور الأولوية ووزنه مضاعف»، ولم يعد كذلك
    expect(fieldsFor([{ key: 't', type: 'text', track: true, hint: 'هذا محور الأولوية' }], I, null, false, { t: 'نص' })[0].hint).toBeNull();
    expect(fieldsFor(f, I, null, false, {}).map((x) => x.key)).toEqual(['a']);
    expect(fieldsFor(f, I, null, true, {}).map((x) => x.key)).toEqual(['a', 't']);
  });
  it('باب بدأه ثم نزل مستواه: يبقى في كتابه، ولا يعدّه حساب المطلوب', () => {
    const mods = [{ id: '4', dimension: 'milestone', min_level: 'beginner', sort: 1, body_md: 'x' }, { id: '5', dimension: 'milestone', min_level: I, sort: 2, body_md: 'x' }];
    const low = { milestone: 'beginner' };
    expect(handbookModulesFor(mods, low).map((m) => m.id)).toEqual(['4']);
    expect(handbookModulesFor(mods, low, new Set(['5'])).map((m) => m.id)).toEqual(['4', '5']);
  });
  it('سجل الرحلة: فتحها بمبدئي ثم ثباته سطران، بلا مستوى ولا اسم', () => {
    const out = journeyLedger({ participantId: 'p', history: [
      { action: 'placement.open', created_at: '2026-12-01T08:00:00Z', actor_type: 'system', after: { levels: { milestone: 'beginner' } } },
      { action: 'placement.confirm-all', created_at: '2026-12-20T08:00:00Z', actor_type: 'system' },
      // إعادة قياس وقراءتان متزامنتان: لا يتكرر السطران
      { action: 'placement.open', created_at: '2026-12-10T08:00:00Z', actor_type: 'system' }, { action: 'placement.confirm-all', created_at: '2026-12-20T08:00:00Z', actor_type: 'system' },
    ] });
    expect(out.filter((x) => x.domain === 'milestone')).toHaveLength(2);
    expect(JSON.stringify(out)).toContain('بدأ رحلته بمستوى مبدئي');
    expect(JSON.stringify(out)).toContain('ثبت مستواه في الأطر الثلاثة');
    expect(JSON.stringify(out)).not.toMatch(/beginner|تأسيسي/);
  });
  it('مرحلة الاعتماد: لا نص منها يعد باعتماد مستشار', () => {
    const [s] = provisionalApproval([{ key: 'approval', title_ar: 'اعتماد المستوى', description_ar: 'يعتمد المستشار مستواك', outcome_ar: 'اعتماد', activities_ar: ['اعتماد'], duration_label: 'يومان', items: [{ code: 'AP-OK', title_ar: 'اعتماد' }] }], 'x');
    expect(JSON.stringify(s)).not.toMatch(/اعتماد|يعتمد|يومان/);
  });
  it('إعادة القياس: لمن رحلته مفتوحة بمستوى مبدئي، لا لمن أنهى البرنامج', () => {
    const p = (status) => ({ status, placements: DIMENSIONS.map((dimension) => ({ dimension, level: I, source: 'provisional' })) });
    expect([canRequestRetake(p('placed'), { status: 'submitted' }), canRequestRetake(p('completed'), { status: 'submitted' })]).toEqual([true, false]);
  });
});

describe('من يرى ماذا', () => {
  const row = (x = {}) => ({ id: 'r', dimension: 'impact', status: 'submitted', variant: 'own', answer: 'نص', exam_level: A, sampled: true, talk_reason: null, read_at: null, objected_at: null, objection_at: null, ...x });
  it('القارئ قبل قراءته: السؤال والإجابة والسلم وحدها، وبعدها القرار', () => {
    expect(Object.keys(proofForReader(row())).sort()).toEqual(['answer', 'ask', 'dimension', 'id', 'read', 'rubric', 'status', 'submitted_at', 'variant']);
    expect(proofForReader(row({ read_at: 'x', read_level: B }))).toMatchObject({ exam_level: A, provisional_level: I, read_level: B });
    expect(JSON.stringify(proofForReader(row({ read_at: 'x' })))).not.toContain('sampled');
  });
  it('المشارك: سبب الحديث بنصه، ولا قياس ولا قراءة ولا عينة', () => {
    const v = proofForMe(row({ status: 'talk', talk_reason: 'below', read_level: B, read_note: 'ملاحظة' }));
    expect(v.talk).toBe(TALK_REASON_ME_AR.below);
    for (const k of ['exam_level', 'read_level', 'read_note', 'sampled', 'talk_reason']) expect(v).not.toHaveProperty(k);
  });
  it('الحجب حتى تُقرأ الأدلة كلها، والحديث بلا دليل يُحجب حتى يُحفظ', () => {
    expect(examHidden([row(), row({ read_at: 'x' })])).toBe(true);
    expect(examHidden([row({ read_at: 'x', status: 'talk' }), row({ status: 'confirmed' }), row({ status: 'confirmed', talk_reason: 'no_proof' })])).toBe(false);
    expect(examHidden([row({ status: 'talk', talk_reason: 'no_proof' })])).toBe(true);
    expect(proofForReader(row({ status: 'talk', talk_reason: 'no_proof', answer: 'مسودة' }))).toMatchObject({ answer: '', talk_reason: 'no_proof' });
    expect(proofForReader(row({ status: 'talk', talk_reason: 'no_proof' }))).not.toHaveProperty('exam_level');
    expect(proofForReader(row({ read_at: 'x', read_by: 'a@b.c' }))).not.toHaveProperty('read_by');
    expect(examHidden([])).toBe(false);
  });
  it('ما ينتظر قارئًا', () => {
    expect([row(), row({ status: 'talk' }), row({ status: 'offer' }), row({ status: 'open' }), row({ status: 'confirmed' }), row({ status: 'confirmed', objected_at: 'x' }), row({ status: 'confirmed', objected_at: 'x', objection_at: 'y' })].map(proofWork))
      .toEqual(['read', 'talk', null, null, null, 'objection', null]);
  });
  it('المبدئي يفتح ولا يُقال عنه معتمد', () => {
    const pl = (n) => DIMENSIONS.map((dimension, i) => ({ dimension, level: B, source: i < n ? 'assessment' : 'provisional', approved_at: i < n ? '2026-12-24T00:00:00Z' : null, decided_at: '2026-12-20T00:00:00Z' }));
    expect(approvalOf(pl(0))).toMatchObject({ approved: false, opened: true, provisional: true });
    expect(approvalOf(pl(2))).toMatchObject({ approved: false, opened: true, provisional: true });
    expect(approvalOf(pl(3))).toMatchObject({ approved: true, opened: true, provisional: false });
    expect(approvalOf(pl(0).slice(1)).opened).toBe(false);
  });
});

describe('الترحيل', () => {
  const M = read('supabase/migrations/20261224140000_leaders_level_proofs.sql');
  const SUPABASE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create function auth.role() returns text language sql as 'select null::text';
    create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
  const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  let d;
  beforeAll(async () => {
    d = new PGlite();
    await d.exec(SUPABASE);
    await d.exec(read('supabase/schema/baseline.sql'));
    // قبل الترحيل: بلا جدول، والقيد بقيمتيه، وفي القاعدة تسكين قائم
    await d.exec(`set search_path to public, leaders; drop table leaders.level_proofs; alter table leaders.placements drop constraint placements_source_check;
      alter table leaders.placements add constraint placements_source_check check (source in ('assessment', 'admin'));
      insert into leaders.participants (id, email, full_name) values ('${U(1)}', 'a@example.test', 'أ'), ('${U(2)}', 'b@example.test', 'ب');
      insert into leaders.placements (participant_id, dimension, level, source, approved_at) values ('${U(2)}', 'impact', 'beginner', 'admin', now());`);
  }, 120000);
  it('قبله تُرد القيمة المبدئية، وبعده تُقبل، وما كان قائمًا كما هو، ويُعاد بلا أثر', async () => {
    const put = `insert into leaders.placements (participant_id, dimension, level, source) values ('${U(1)}', 'impact', 'beginner', 'provisional')`;
    await expect(d.query(put)).rejects.toThrow(/placements_source_check/);
    await d.exec(M); await d.exec(M);
    await d.query(put);
    await expect(d.query(put.replace("'impact'", "'milestone'").replace("'provisional'", "'x'"))).rejects.toThrow(/placements_source_check/);
    expect((await d.query(`select source from leaders.placements where participant_id = '${U(2)}'`)).rows).toEqual([{ source: 'admin' }]);
  });
  it('صف واحد لكل إطار، بحدود النص والحالة، ويُمحى مع المشارك', async () => {
    const put = (x = '') => d.query(`insert into leaders.level_proofs (participant_id, dimension, exam_level${x && ', answer'}) values ('${U(1)}', 'impact', 'advanced'${x})`);
    await expect(put(`, repeat('ا', ${PROOF_MAX + 1})`)).rejects.toThrow(/answer/);
    await put(`, repeat('ا', ${PROOF_MAX})`);
    await expect(put()).rejects.toThrow(/participant_id_dimension/);
    await expect(d.query("update leaders.level_proofs set status = 'x'")).rejects.toThrow(/status/);
    expect((await d.query('select status, variant, sampled from leaders.level_proofs')).rows).toEqual([{ status: 'open', variant: 'own', sampled: false }]);
    await d.query(`delete from leaders.participants where id = '${U(1)}'`);
    expect((await d.query('select count(*)::int n from leaders.level_proofs')).rows[0].n).toBe(0);
  });
  it('لا يصل الجدول إلا دور الخدمة', async () => {
    const can = async (r) => (await d.query(`select has_table_privilege('${r}', 'leaders.level_proofs', 'select') ok`)).rows[0].ok;
    expect([await can('anon'), await can('authenticated'), await can('service_role')]).toEqual([false, false, true]);
    expect((await d.query("select relrowsecurity ok from pg_class where oid = 'leaders.level_proofs'::regclass")).rows[0].ok).toBe(true);
  });
  it('الدمج: المثبت يفوز، ثم الأبعد في مراحل الإثبات، وبقية الجداول برتبتها', async () => {
    const gt = async (a, b) => (await d.query('select leaders.merge_rank($1, $2::jsonb) > leaders.merge_rank($1, $3::jsonb) ok', ['leaders.level_proofs', JSON.stringify(a), JSON.stringify(b)])).rows[0].ok;
    const at = '2026-12-20T00:00:00Z';
    expect(await gt({ status: 'confirmed', decided_at: at }, { status: 'talk', submitted_at: at })).toBe(true);
    expect(await gt({ status: 'submitted', submitted_at: at }, { status: 'open' })).toBe(true);
    expect(await gt({ status: 'open' }, { status: 'submitted', submitted_at: at })).toBe(false);
    expect((await d.query("select leaders.merge_rank('leaders.placements', '{\"approved_at\": \"2026-12-20T00:00:00Z\"}'::jsonb) r")).rows[0].r[0]).toBe('1');
    // رحلة فُتحت بمستوى مبدئي لا يغلقها تسكين أحدث ينتظر الاعتماد
    const pl = async (a, b) => (await d.query("select leaders.merge_rank('leaders.placements', $1::jsonb) > leaders.merge_rank('leaders.placements', $2::jsonb) ok", [JSON.stringify(a), JSON.stringify(b)])).rows[0].ok;
    expect(await pl({ source: 'provisional', decided_at: at }, { source: 'assessment', decided_at: '2026-12-23T00:00:00Z' })).toBe(true);
    expect(await pl({ source: 'provisional', decided_at: at }, { source: 'admin', approved_at: at })).toBe(false);
  });
});
