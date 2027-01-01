// خصوصية المشارك: ما يدخل نسخة بياناته وما يُحجب، وطلب الحذف
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanReason, ERASE_REPLY_DAYS, eraseDue, eraseView, EXPORT_SKIPPED, EXPORT_TABLES, isSecretColumn, scrubRow } from '../../supabase/functions/leaders-api/privacy.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
// والترحيلات التي لم تدخل خط الأساس بعد (لم تُطبَّق على الإنتاج) تُقرأ معه، فجدولها الجديد محروس من يومه
const PENDING = ['20261215100000_leaders_participant_due_extensions', '20261216100000_leaders_chapter_threads', '20261223100000_leaders_my_calendar_sprint_pulse', '20270101100000_leaders_participant_followups'];
const schema = [read('supabase/schema/baseline.sql'), ...PENDING.map((n) => read(`supabase/migrations/${n}.sql`))].join('\n');
const tables = [...schema.matchAll(/create table (?:if not exists )?leaders\.(\w+) \(([\s\S]*?)\n\);/g)]
  .map(([, name, body]) => ({ name, cols: body.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter(Boolean) }));

describe('نسخة بيانات المشارك', () => {
  it('كل جدول فيه participant_id مذكور في التصدير أو في المستثنى بسببه', () => {
    const withParticipant = tables.filter((t) => t.cols.includes('participant_id')).map((t) => t.name);
    expect(withParticipant.length).toBeGreaterThan(25);
    const unknown = withParticipant.filter((t) => !(t in EXPORT_TABLES) && !(t in EXPORT_SKIPPED));
    expect(unknown).toEqual([]);
  });
  it('كل جدول في التصدير موجود في المخطط وفيه participant_id، وكل عمود محجوب فيه حقيقي', () => {
    for (const [name, hidden] of Object.entries(EXPORT_TABLES)) {
      const t = tables.find((x) => x.name === name);
      expect(t, name).toBeTruthy();
      expect(t.cols, name).toContain('participant_id');
      for (const c of hidden) expect(t.cols, `${name}.${c}`).toContain(c);
    }
  });
  it('لا يخرج رمز ولا بصمة ولا مفتاح دخول من أي جدول', () => {
    for (const t of tables.filter((x) => x.name in EXPORT_TABLES || x.name === 'participants')) {
      const row = Object.fromEntries(t.cols.map((c) => [c, 'x']));
      const out = Object.keys(scrubRow(t.name, row));
      expect(out.filter((c) => /token|hash|public_key|credential|signature/.test(c)), t.name).toEqual([]);
    }
    expect(isSecretColumn('token_hash')).toBe(true);
    expect(isSecretColumn('sponsor_token_hash')).toBe(true);
    expect(isSecretColumn('full_name')).toBe(false);
  });
  it('إجابات المقيّمين وأصوات لجنة التقييم لا تخرج، وما أدخله المشارك يخرج', () => {
    const r = scrubRow('raters', { id: 1, email: 'a@b.c', full_name: 'س', relation: 'peer', answers: { q: 5 }, comment: 'سري', token_hash: 'h', status: 'submitted' });
    expect(r).toEqual({ id: 1, email: 'a@b.c', full_name: 'س', relation: 'peer', status: 'submitted' });
    const f = scrubRow('final_evaluations', { score: 80, decision: 'pass', votes: [{ by: 'x' }], submitted_by: 'x' });
    expect(f).toEqual({ score: 80, decision: 'pass' });
  });
});

describe('طلب الحذف', () => {
  it('السبب يُنظَّف ويُحدّ، والفارغ يصير null', () => {
    expect(cleanReason('  لا   أحتاج\nالحساب ')).toBe('لا أحتاج الحساب');
    expect(cleanReason('')).toBeNull();
    expect(cleanReason('أ'.repeat(900))).toHaveLength(500);
  });
  it('المهلة ثلاثون يومًا من تاريخ الطلب', () => {
    expect(ERASE_REPLY_DAYS).toBe(30);
    expect(eraseDue('2026-11-10T00:00:00Z')).toBe('2026-12-10T00:00:00.000Z');
    expect(eraseView(null)).toBeNull();
    expect(eraseView({ id: 'r', status: 'pending', created_at: '2026-11-10T00:00:00Z', reason: null, participant_id: 'p' }))
      .toEqual({ id: 'r', status: 'pending', created_at: '2026-11-10T00:00:00Z', due_at: '2026-12-10T00:00:00.000Z', reason: null });
  });
});

describe('الربط', () => {
  const index = read('supabase/functions/leaders-api/index.ts');
  it('الإجراءات الثلاثة مسجلة للمشارك ولا تحتاج دفعًا', () => {
    for (const a of ['me.privacy', 'me.export', 'me.erase-request']) {
      expect(index).toMatch(new RegExp(`'${a.replace('.', '\\.')}': \\(p`));
      expect(index.match(/const PAY_FREE = new Set\(\[[\s\S]*?\]\)/)[0]).toContain(`'${a}'`);
    }
  });
  it('تنفيذ المدير للحذف: رقم الطلب قبل الحذف، والصف قبل الملفات، والطلب يُغلق برقمه بعد نجاح الحذف وحده', () => {
    const admin = read('supabase/functions/leaders-api/admin.ts');
    // الحذف الإداري يرفض من له طلب قائم قبل أي حذف، والقلب المشترك (removeParticipant) يحذف الصف قبل الملفات ثم يُغلق الطلب
    const del = admin.slice(admin.indexOf('export async function participantDelete'), admin.indexOf('export async function removeParticipant'));
    expect(del.indexOf('await pendingEraseId(id)')).toBeGreaterThan(0);
    expect(del.indexOf('await pendingEraseId(id)')).toBeLessThan(del.indexOf('return removeParticipant('));
    const fn = admin.slice(admin.indexOf('export async function removeParticipant'), admin.indexOf('async function purgeQueuedMail'));
    const at = (s) => { const i = fn.indexOf(s); expect(i, s).toBeGreaterThan(0); return i; };
    expect(at("db.rpc('erasure_purge'")).toBeLessThan(at('storage.from(BUCKET).remove(paths)'));
    expect(at("db.from('participants').delete().eq('id', id)")).toBeLessThan(at('storage.from(BUCKET).remove(paths)'));
    expect(at("db.from('participants').delete().eq('id', id)")).toBeLessThan(at('await closeErasure(request, a.email'));
    expect(read('supabase/functions/leaders-api/privacy.ts')).toMatch(/export async function closeOnDelete\(requestId[\s\S]{0,600}\.eq\('id', requestId\)/);
  });
  it('التطبيق يعرض الخدمة في صفحة الملف', () => {
    expect(read('leaders-app/src/App.jsx')).toMatch(/<MyData /);
    const ui = read('leaders-app/src/screens/MyData.jsx');
    for (const a of ['me.privacy', 'me.export', 'me.erase-request']) expect(ui).toContain(`'${a}'`);
  });
});

describe('أعمدة ترحيلات لم تُطبَّق بعد (تقييم 360)', async () => {
  const { EXPORT_HIDDEN_PENDING, EXPORT_FEEDBACK_COLUMNS } = await import('../../supabase/functions/leaders-api/privacy.js');
  const migrations = ['20261111130000_leaders_feedback360_rater_form', '20261111130200_leaders_feedback_cycles'].map((n) => read(`supabase/migrations/${n}.sql`)).join('\n');
  it('المحجوب المعلّق عمود حقيقي في ترحيله، ولا يخرج في النسخة', () => {
    for (const [t, cols] of Object.entries(EXPORT_HIDDEN_PENDING)) for (const c of cols) expect(migrations, `${t}.${c}`).toMatch(new RegExp(`alter table leaders\\.${t} add column if not exists ${c} `));
    const r = scrubRow('raters', { id: 1, open_answers: { continue: 'سري' }, contact_freq: 'weekly', comment_hidden: true, relation: 'peer' });
    expect(r).toEqual({ id: 1, relation: 'peer' });
  });
  it('دورة 360 تخرج بأعمدتها المعلنة وحدها، بلا من اعتمد وسلّم', () => {
    for (const c of EXPORT_FEEDBACK_COLUMNS.split(', ')) expect(migrations, c).toMatch(new RegExp(`\\n  ${c} `));
    expect(EXPORT_FEEDBACK_COLUMNS).not.toMatch(/approved_by|released_by/);
  });
});

// تدقيق 2026-11-14 (N3 وN4): النسخة لا تكشف مفتاح الإجابة ولا ما يُحجب عن المشارك في بقية التطبيق
describe('نسخة البيانات لا تسرّب ما يُحجب', () => {
  const src = (f) => read(`supabase/functions/leaders-api/${f}`);
  it('إجابات القياس للمُرسَل وحده وبلا درجة السؤال', async () => {
    const { answersExportable, EXPORT_ANSWER_COLUMNS } = await import('../../supabase/functions/leaders-api/privacy.js');
    expect(answersExportable({ status: 'in_progress' })).toBe(false);
    expect(answersExportable({ status: 'void' })).toBe(false);
    expect(answersExportable({ status: 'submitted' })).toBe(true);
    expect(EXPORT_ANSWER_COLUMNS.split(', ')).not.toContain('score');
    const ts = src('privacy.ts');
    expect(ts).toContain(".filter(answersExportable).map((a) => a.id)");
    expect(ts).toContain("from('assessment_answers').select(EXPORT_ANSWER_COLUMNS)");
    expect(ts).not.toMatch(/from\('assessment_answers'\)\.select\('\*'\)/);
  });
  it('تقييم الخبير للمشارك والتقييم الختامي غير المعتمد لا يخرجان', async () => {
    const { exportable, scrubRow } = await import('../../supabase/functions/leaders-api/privacy.js');
    expect(exportable('expert_ratings', { direction: 'to_participant' })).toBe(false);
    expect(exportable('expert_ratings', { direction: 'to_expert' })).toBe(true);
    expect(exportable('final_evaluations', { status: 'draft' })).toBe(false);
    expect(exportable('final_evaluations', { status: 'pending' })).toBe(false);
    expect(exportable('final_evaluations', { status: 'approved' })).toBe(true);
    expect(exportable('enrollments', {})).toBe(true);
    expect(scrubRow('final_evaluations', { score: 80, decision: 'pass', adjust: { by: 'x' }, snapshot: {} })).toEqual({ score: 80, decision: 'pass' });
  });
  it('مقيّمو 360: يخرج من سُمّي، لا من استجاب ومتى. ومقيّمو الأثر تبقى حالتهم', async () => {
    const { scrubRow } = await import('../../supabase/functions/leaders-api/privacy.js');
    const r = { full_name: 'زميل', phase: 'f360', status: 'submitted', opened_at: 'x', submitted_at: 'y', expires_at: 'w', invited_at: 'z' };
    expect(scrubRow('raters', r)).toEqual({ full_name: 'زميل', phase: 'f360', invited_at: 'z' });
    expect(scrubRow('raters', { ...r, phase: 'post' }).status).toBe('submitted');
  });
  it('ملاحظات الإدارة الداخلية لا تخرج', async () => {
    const { scrubRow } = await import('../../supabase/functions/leaders-api/privacy.js');
    expect(scrubRow('payments', { amount_cents: 199, admin_note: 'داخلي', customer_id: 'c' })).toEqual({ amount_cents: 199 });
    expect(scrubRow('placements', { level: 'beginner', admin_note: 'داخلي' })).toEqual({ level: 'beginner' });
    expect(scrubRow('expert_requests', { role: 'coach', tried: ['e1'] })).toEqual({ role: 'coach' });
  });
});
