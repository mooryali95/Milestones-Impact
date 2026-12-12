// @vitest-environment jsdom
// فلاتر البطاقة للإدارة (تصور البطاقة والوثيقة 2026-12-12، المرحلة 3): حالة البطاقة لكل صف له بطاقة، وفلترها، والعرض الجاهز
// «بطاقة معتمدة ولم تُقدَّم الوثيقة»، وتفصيل «البطاقة» قابل للنقر بعدّ لا يتغير، وعمود «بطاقة المبادرة» في التنزيلات
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { CAP_FLAGS, CAP_VIEWS, CARD_READY_VIEW, cardReady, facetCounts, LIST_KEYS, passes, predicates } from '../../supabase/functions/leaders-api/capstone-views.js';
import { CARD_FILTER_AR } from '../../supabase/functions/leaders-api/labels.js';
import { exportColumns, exportRows } from '../../supabase/functions/leaders-api/participants-export.js';

vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: StageBoard } = await import('./screens/StageBoard.jsx');
const { capQuery, cardLineShown } = await import('./screens/Capstones.jsx');

const row = (id, stage, card_state = null) => ({ participant_id: id, initiative_stage: stage, card_state });
const rows = [row('a', 'card', 'approved'), row('b', 'card', 'waiting'), row('c', 'chapters', 'approved'), row('d', 'submitted', 'approved'), row('e', 'not_started'), row('f', 'chapters', 'draft')];
const ids = (q) => rows.filter((x) => passes(predicates(q), x)).map((x) => x.participant_id);

describe('فلتر حالة البطاقة والعرض الجاهز', () => {
  it('card في مفاتيح الجسم، ويصفّي بحالة البطاقة في أي مرحلة، وقيمة غير معروفة لا تصفّي', () => {
    expect(LIST_KEYS).toContain('card');
    expect(ids({ card: 'approved' })).toEqual(['a', 'c', 'd']);
    expect(ids({ stage: 'card', card: 'approved' })).toEqual(['a']);
    expect(ids({ card: 'bogus' })).toHaveLength(rows.length);
  });
  it('«بطاقة معتمدة ولم تُقدَّم الوثيقة»: معتمدة في «البطاقة» أو «الفصول» وحدهما، علمًا في الشريط بعد «البطاقة»', () => {
    expect(rows.filter(cardReady).map((x) => x.participant_id)).toEqual(['a', 'c']);
    // إعادة التقديم بطلب المشارك تقع في «الفصول» وصفها returned: قُدّمت قبلها، فليست «لم تُقدَّم»
    expect(cardReady({ ...row('r', 'chapters', 'approved'), status: 'returned' })).toBe(false);
    expect(cardReady({ ...row('r', 'chapters', 'approved'), status: 'draft' })).toBe(true);
    expect(ids({ flag: CARD_READY_VIEW })).toEqual(['a', 'c']);
    expect(CAP_FLAGS.find((f) => f.key === CARD_READY_VIEW).label).toBe(CARD_FILTER_AR.ready);
    const keys = CAP_VIEWS.map((v) => v.key);
    expect(keys.indexOf(CARD_READY_VIEW)).toBe(keys.indexOf('card') + 1);
  });
  it('العد: تفصيل «البطاقة» لمرحلتها وحدها ولا يتغير بفلتر حالة البطاقة، وعدد المرحلة لا يتغير', () => {
    const all = facetCounts(rows, predicates({}));
    expect(all.stages.card).toBe(2);
    expect(all.cards).toEqual({ draft: 0, waiting: 1, returned: 0, approved: 1 });
    expect(all.flags[CARD_READY_VIEW]).toBe(2);
    const q = { stage: 'card', card: 'approved' };
    const picked = facetCounts(rows, predicates(q), q);
    expect(picked.cards).toEqual(all.cards);
    // حالة مختارة من تفصيل «البطاقة» لا تُنقص أعداد المراحل: «البطاقة» تبقى مجموع تفصيلها
    expect(picked.stages).toEqual(all.stages);
    expect(picked.stages.card).toBe(Object.values(picked.cards).reduce((a, n) => a + n, 0));
    // مع مرحلة أخرى (حقل «حالات البطاقة»): شرط وجهي كغيره
    const q2 = { stage: 'chapters', card: 'approved' };
    expect(facetCounts(rows, predicates(q2), q2).stages).toMatchObject({ card: 1, chapters: 1, submitted: 1, not_started: 0 });
  });
  it('الشاشة ترسل card للخادم، وسطر البطاقة في الصف بعد بدء الوثيقة', () => {
    expect(capQuery({ view: 'card', card: 'approved' })).toMatchObject({ stage: 'card', card: 'approved' });
    expect(capQuery({ view: 'all' }).card).toBeUndefined();
    expect([row('x', 'chapters', 'approved'), row('x', 'submitted', 'approved'), row('x', 'submitted', 'waiting'), row('x', 'card', 'approved'), row('x', 'chapters')].map(cardLineShown))
      .toEqual([true, false, true, false, false]);
  });
});

describe('«مراحل المبادرات»: تفصيل البطاقة قابل للنقر', () => {
  const STAGES = { not_started: 1, card: 2, chapters: 2, submitted: 1, returned: 0, accepted: 0, sponsor: 0, approved: 0 };
  it('زر لكل حالة غير صفرية، والنقر يضع الحالة ويرفعها، وزر المرحلة غير مضغوط مع حالة مختارة', () => {
    const el = document.createElement('div'); document.body.append(el);
    const r = createRoot(el);
    const picked = [];
    const draw = (card) => act(() => r.render(<StageBoard stages={STAGES} cards={{ draft: 0, waiting: 1, returned: 0, approved: 1 }} current="card" card={card} onPick={() => {}} onPickCard={(c) => picked.push(c)} />));
    draw('');
    const group = el.querySelector('[data-testid=stage-card-states]');
    expect(group.getAttribute('role')).toBe('group');
    expect([...group.querySelectorAll('button')].map((b) => b.dataset.card)).toEqual(['waiting', 'approved']);
    expect(el.querySelector('[data-stage=card]').getAttribute('aria-pressed')).toBe('true');
    act(() => group.querySelector('[data-card=approved]').click());
    draw('approved');
    expect(el.querySelector('[data-card=approved]').getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-stage=card]').getAttribute('aria-pressed')).toBe('false');
    act(() => el.querySelector('[data-card=approved]').click());
    expect(picked).toEqual(['approved', '']);
    act(() => r.unmount()); el.remove();
  });
});

describe('«بطاقة المبادرة» في تنزيل المشاركين', () => {
  it('عمود منفصل بعد «حالة الوثيقة» بحالتها المسماة', () => {
    const policy = { groups: ['identity', 'initiative'], levelOnly: false, consent: false, activity: false };
    const cols = exportColumns(['identity', 'initiative'], policy);
    const keys = cols.map((c) => c.key);
    expect(keys.indexOf('card_state')).toBe(keys.indexOf('doc_stage') + 1);
    expect(cols.find((c) => c.key === 'card_state').label).toBe('بطاقة المبادرة');
    const [v] = exportRows({ people: [{ id: 'p' }], initiatives: { p: { initiative: 'م', doc_stage: 'مسودة', card_state: 'approved' } } }, cols, policy);
    expect(v[keys.indexOf('card_state')]).toBe('معتمدة');
  });
});
