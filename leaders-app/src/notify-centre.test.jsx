// مركز الإشعارات المطوَّر للخبير (لجنة التحكيم، المرحلة الثالثة): ثلاثة أوجه (ينتظرك/الكل/المنجز)، وفعل مباشر، و«تم» يغلق العنصر.
// بلا actions.done (المشارك) يبقى المركز كما كان. و«تحكيمي» لا يظهر لمن لا دعوة له ولا بنود.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MessageCenter from './screens/MessageCenter.jsx';
import { MESSAGES_TEXT, PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { xpActionAnchor } from './screens/xp-anchors.js';
import { mailButton, mailShell, mailText, messageBrief } from '../../supabase/functions/_shared/mail.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { act(() => root?.unmount()); host?.remove(); delete window.matchMedia; });
const phone = () => { window.matchMedia = (q) => ({ matches: q.includes('620px'), addEventListener() {}, removeEventListener() {} }); };
const mount = async (ui) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(ui)); return host; };
const future = new Date(Date.now() + 3 * 864e5).toISOString();
const ITEMS = [
  { id: 'n1', category: 'panel', title: 'أُسند إليك تحكيم مبادرة سارة', excerpt: 'قيّمها', ref: 'panel:a:1', action_until: future, resolved_at: null, read_at: null, emailed: false, created_at: '2026-12-05T00:00:00Z' },
  { id: 'n2', category: 'panel', title: 'سلّمت تحكيم مبادرة هند', excerpt: '', ref: 'panel:a:2', action_until: null, resolved_at: '2026-12-04T00:00:00Z', read_at: '2026-12-04T00:00:00Z', emailed: false, created_at: '2026-12-04T00:00:00Z' },
];
const fake = (over = {}) => vi.fn(async (action) => {
  if (action === 'xp.messages') return { success: true, items: ITEMS.map((i) => ({ ...i })), unread: 1, muted: [], categories: [], ...over };
  return { success: true };
});
const ACT = { list: 'xp.messages', read: 'xp.messages-read', prefs: 'xp.mail-prefs', done: 'xp.messages-done' };

describe('مركز الإشعارات', () => {
  it('ينتظرك افتراضيًا بفعل مباشر و«تم»، والمنجز والكل وجهان', async () => {
    const call = fake();
    const h = await mount(<MessageCenter call={call} actions={ACT} actionAnchor={xpActionAnchor} onAction={() => {}} />);
    expect(h.querySelector('[data-testid="notify-centre"]')).toBeTruthy();
    expect(h.querySelectorAll('[data-testid="notify-item"]').length).toBe(1);
    expect(h.textContent).toContain('أُسند إليك تحكيم مبادرة سارة');
    const done = [...h.querySelectorAll('button')].find((b) => b.textContent === MESSAGES_TEXT.markDone);
    await act(async () => done.click());
    expect(call).toHaveBeenCalledWith('xp.messages-done', { ids: ['n1'] });
    expect(h.textContent).toContain(MESSAGES_TEXT.actionEmpty);
    const tab = (k) => [...h.querySelectorAll('[role="tab"]')].find((b) => b.textContent.startsWith(MESSAGES_TEXT.views[k]));
    await act(async () => tab('done').click());
    expect(h.querySelectorAll('[data-testid="notify-item"]').length).toBe(2);
    await act(async () => tab('all').click());
    expect(h.querySelectorAll('[data-testid="notify-item"]').length).toBe(2);
  });
  it('«تم» على بند مجمَّع يغلق صفوفه كلها فلا يعود ما بقي منها', async () => {
    const far = new Date(Date.now() + 5 * 864e5).toISOString();
    const twin = (id, until, at) => ({ id, category: 'panel', title: 'ملاحظة مانعة', excerpt: '', ref: 'panel:a:9', action_until: until, resolved_at: null, read_at: null, emailed: false, created_at: at });
    const call = fake({ items: [twin('g1', far, '2026-12-05T10:00:00Z'), twin('g2', future, '2026-12-05T09:00:00Z')] });
    const h = await mount(<MessageCenter call={call} actions={ACT} />);
    expect(h.querySelectorAll('[data-testid="notify-item"]').length).toBe(1);
    const done = [...h.querySelectorAll('button')].find((b) => b.textContent === MESSAGES_TEXT.markDone);
    await act(async () => done.click());
    const sent = call.mock.calls.find(([a]) => a === 'xp.messages-done')[1].ids;
    expect([...sent].sort()).toEqual(['g1', 'g2']);
    expect(h.textContent).toContain(MESSAGES_TEXT.actionEmpty);
  });
  it('«تم» المرفوض يعيد العنصر', async () => {
    const call = vi.fn(async (a) => (a === 'xp.messages' ? { success: true, items: ITEMS.map((i) => ({ ...i })), unread: 1, muted: [], categories: [] } : { success: false, message: 'تعذّر' }));
    const h = await mount(<MessageCenter call={call} actions={ACT} />);
    const done = [...h.querySelectorAll('button')].find((b) => b.textContent === MESSAGES_TEXT.markDone);
    await act(async () => done.click());
    expect(h.querySelectorAll('[data-testid="notify-item"]').length).toBe(1);
  });
  it('بلا actions.done يبقى المركز كما كان', async () => {
    const h = await mount(<MessageCenter call={fake()} actions={{ list: 'xp.messages', read: 'xp.messages-read', prefs: 'xp.mail-prefs' }} />);
    expect(h.querySelector('[data-testid="notify-centre"]')).toBeNull();
    expect(h.querySelectorAll('[role="tab"]').length).toBe(0);
  });
  it('على الهاتف: ما ينتظره أولًا، ثم المنجز وبريد القرار وأنواع البريد أسطرًا مطوية بقيمها، وكل رسالة مرة واحدة', async () => {
    phone();
    const read = { id: 'n3', category: 'panel', title: 'قبلت نورة موعدك', excerpt: '', ref: null, action_until: null, resolved_at: null, read_at: '2026-12-04T00:00:00Z', emailed: true, created_at: '2026-12-03T00:00:00Z' };
    const delivery = { active: true, mode: 'daily', quiet_from: 22, quiet_to: 7, digest: 'off', modes: [{ key: 'grouped', label: 'مجمّع' }, { key: 'daily', label: 'مرة يوميًا' }], digests: [{ key: 'off', label: 'لا يصلني' }] };
    const call = fake({ items: [...ITEMS.map((i) => ({ ...i })), read], delivery });
    const onUnread = vi.fn();
    const h = await mount(<MessageCenter call={call} actions={ACT} text={{ waitingGo: 'افتحه في لوحتك' }} actionAnchor={xpActionAnchor} onAction={() => {}} onUnread={onUnread} />);
    expect(h.querySelector('[data-testid="notify-centre"]')).toBeNull();
    expect(h.textContent).not.toContain(MESSAGES_TEXT.muted);   // بريده مؤجل إلى رسالته المجمّعة لا موقوف
    for (const i of ['سارة', 'هند', 'نورة']) expect(h.textContent.split(i).length - 1, i).toBe(1);
    const rows = [...h.querySelectorAll('.stp-rows > details, .stp-rows > div > details')];
    expect(rows.map((r) => r.querySelector('summary').textContent)).toEqual([`${MESSAGES_TEXT.views.done}1`, 'ما ينتظر قراركمرة يوميًا', `${MESSAGES_TEXT.prefs}كل الأنواع`]);
    expect(rows.some((r) => r.open)).toBe(false);
    const done = [...h.querySelectorAll('button')].find((b) => b.textContent === MESSAGES_TEXT.markDone);
    await act(async () => done.click());
    expect(call).toHaveBeenCalledWith('xp.messages-done', { ids: ['n1'] });
    expect(h.querySelectorAll('[data-testid="msg-wait"]').length).toBe(0);
    expect(h.textContent).toContain(MESSAGES_TEXT.actionEmpty);
    expect(h.querySelector('[data-row="done"] summary small').textContent).toBe('2');
    // «تم» يقرؤه، فيخرج من عدد غير المقروء هنا وفي الترويسة
    expect(onUnread).toHaveBeenLastCalledWith(0);
    expect(h.textContent).not.toContain(MESSAGES_TEXT.markAll);
  });
  it('شكل الهاتف للخبير وحده: بريد الجهة قسم واحد كما كان، ورسائل المشارك بلا «تم» ولا سطر منجز', async () => {
    phone();
    const org = await mount(<MessageCenter call={vi.fn(async () => ({ success: true, muted: [], categories: [{ key: 'a', label: 'أ', hint: '' }] }))} actions={{ list: 'coord.mail-prefs', prefs: 'coord.mail-prefs' }} inbox={false} />);
    expect(org.querySelector('section#prefs.card h2#prefs-h')).toBeTruthy();
    expect(org.querySelectorAll('details, .stp, .msgs-xp').length).toBe(0);
    act(() => root.unmount()); host.remove();
    const me = await mount(<MessageCenter call={vi.fn(async () => ({ success: true, unread: 1, items: ITEMS.map((i) => ({ ...i })) }))} actions={{ list: 'me.messages', read: 'me.messages-read', prefs: 'me.mail-prefs' }} />);
    expect(me.querySelector('.msgs-xp, [data-row="done"], [data-row="delivery"]')).toBeNull();
    expect([...me.querySelectorAll('button')].some((b) => b.textContent === MESSAGES_TEXT.markDone)).toBe(false);
    expect(me.textContent).toContain(MESSAGES_TEXT.muted);
  });
  it('على الهاتف: «تم» المرفوض يعيد العنصر ويقول السبب', async () => {
    phone();
    const call = vi.fn(async (a) => (a === 'xp.messages' ? { success: true, items: ITEMS.map((i) => ({ ...i })), unread: 1 } : { success: false, message: 'تعذّر' }));
    const onUnread = vi.fn();
    const h = await mount(<MessageCenter call={call} actions={ACT} onUnread={onUnread} />);
    await act(async () => [...h.querySelectorAll('button')].find((b) => b.textContent === MESSAGES_TEXT.markDone).click());
    expect(h.querySelectorAll('[data-testid="msg-wait"]').length).toBe(1);
    expect(h.querySelector('[role="alert"]').textContent).toContain('تعذّر');
    expect(onUnread).toHaveBeenLastCalledWith(1);
  });
  it('مرجع اللجنة يفتح «تحكيمي» في اللوحة', () => {
    expect([xpActionAnchor('panel:a:1'), xpActionAnchor('panel:s:v'), xpActionAnchor('panel:m:c')]).toEqual(['xp-panel', 'xp-panel', 'xp-panel']);
  });
});

describe('«تحكيمي» ونمط اللجنة', () => {
  const src = (p) => readFileSync(join(__dirname, p), 'utf8');
  it('القسم في لوحة الخبير، والإجراءات من xp.panel-*، ولا يقرأ من الزملاء شيئًا', () => {
    expect(src('screens/ExpertPortal.jsx')).toMatch(/<div id="xp-panel"( hidden=\{[^}]*\})?><Guard .*?><PanelWork/);
    const pw = src('screens/PanelWork.jsx');
    for (const a of ['xp.panel-calls', 'xp.panel-items', 'xp.panel-volunteer', 'xp.panel-brief-ack']) expect(pw).toContain(a);
    const cr = src('screens/CapstoneReview.jsx');
    const form = cr.slice(cr.indexOf('export function PanelJudgeForm'), cr.indexOf('export function PanelSummaryForm'));
    for (const a of ['xp.panel-open', 'xp.panel-submit', 'xp.panel-release']) expect(form).toContain(a);
    // لا يمر بقرار الوثيقة، ولا يقرأ متوسطًا ولا تباينًا
    expect(form).not.toMatch(/xp\.capstone-review|spread|aggregate|per_criterion/);
    expect(form).toMatch(/no_conflict: true/);
    expect(PANEL_AR.brief.lines.length).toBe(8);
  });
  it('إشعار مشارك جديد من قالب بزر يعرض زر الفعل (المقتطف المخزن من messageBrief)', async () => {
    const title = 'تذكير بموعد التسليم';
    const { excerpt } = messageBrief(mailShell(title, `${mailText('أهلًا سارة،')}${mailText('بقي يومان على موعد التسليم.')}${mailButton('https://leaders.test/journey', 'افتح رحلتك')}`), title);
    const item = { id: 'm1', category: 'deadline', title, excerpt, ref: null, action_until: null, resolved_at: null, read_at: null, emailed: true, created_at: '2026-12-05T00:00:00Z' };
    const call = vi.fn(async (a) => (a === 'me.messages' ? { success: true, items: [item], unread: 1, muted: [], categories: [] } : { success: true }));
    const h = await mount(<MessageCenter call={call} actions={{ list: 'me.messages', read: 'me.messages-read', prefs: 'me.mail-prefs' }} />);
    const a = [...h.querySelectorAll('a')].find((x) => x.getAttribute('href') === 'https://leaders.test/journey');
    expect(a?.textContent).toBe('افتح رحلتك');
    expect(h.textContent).toContain('بقي يومان على موعد التسليم.');
    expect(h.textContent).not.toContain('https://');
  });
});
