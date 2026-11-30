// «جهّز حسابًا مطابقًا» (تصور «اعرض كما يراه»، المرحلة 2) في اللوحة: السبب قبل الطلب، والطلب لا يحمل إلا المعرّف والسبب،
// وأمر في صف المشارك وفي البحث الشامل. السلوك على الخادم (لا نص يُنسخ، والهدف is_demo) في demo_match_test.ts (Deno).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const calls = [];
vi.mock('./leaders.js', () => ({ L: vi.fn(async (action, body) => { calls.push([action, body]); return action === 'admin.demo-match' ? { success: true, level: 'تأسيسي', cohort: { id: 'c1' } } : { success: true, url: 'https://x/#demo=t' }; }) }));
const { demoMatch, DEMO_MATCH_AR, DEMO_MATCH_ASK_AR } = await import('./demo-match.js');

const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');

describe('جهّز حسابًا مطابقًا', () => {
  beforeEach(() => { calls.length = 0; });
  it('بلا سبب لا طلب', async () => {
    expect(await demoMatch({ id: 'p1', prompt: async () => '  ', toast: () => {}, open: () => true })).toBe(null);
    expect(calls).toEqual([]);
  });
  it('يطلب المطابقة بالمعرّف والسبب وحدهما ثم يفتح حساب دفعته', async () => {
    const opened = [];
    const toasts = [];
    await demoMatch({ id: 'p1', prompt: async () => ' شكوى ', toast: (t) => toasts.push(t), open: () => { const w = { location: {} }; opened.push(w); return w; } });
    expect(calls).toEqual([['admin.demo-match', { participant_id: 'p1', reason: 'شكوى' }], ['admin.demo-open', { cohort_id: 'c1' }]]);
    expect(opened.map((w) => w.location.href)).toEqual(['https://x/#demo=t']);
    expect(toasts[0]).toContain('تأسيسي');
  });
  it('النصوص بلا شرطة، والأمر في صف المشارك وفي البحث الشامل، والخادم يوجّهه بصلاحية الكتابة', () => {
    for (const t of [DEMO_MATCH_AR, DEMO_MATCH_ASK_AR]) expect(DASH.test(t)).toBe(false);
    expect(DEMO_MATCH_ASK_AR).toContain('يُنسخ المستوى والمرحلة فقط، لا بيانات المشارك');
    expect(read('admin-app/src/screens/Participants.jsx')).toContain('demoMatch({ id: p.id, prompt, toast })');
    const pal = read('admin-app/src/Palette.jsx');
    expect(pal).toContain("kind: 'command', id: 'demo-match'");
    expect(pal).toContain('demoMatch({ id: h.id, prompt, toast })');
    expect(read('supabase/functions/leaders-api/index.ts')).toContain("'admin.demo-match': (a, b) => A.writer(a, D.matchParticipant, b),");
  });
});
