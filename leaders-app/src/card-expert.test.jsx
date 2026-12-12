// @vitest-environment jsdom
// ما يراه الخبير من البطاقة والوثيقة (تصور البطاقة والوثيقة 2026-12-12، المرحلة 4): شارتا «بطاقة» و«وثيقة» بلونين بالرموز وحدها
// في المظهرين، وسطر «بطاقة المبادرة معتمدة في (التاريخ) من (الصفة)» في صفحة القرار من card_approval التي يرسلها file.ts
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const DOC = { meta: { status: 'approved', participant: { name: 'سارة' }, submitted_at: '2026-12-01' } };
vi.mock('./api.js', async (orig) => ({
  ...(await orig()),
  xpCall: vi.fn((action) => Promise.resolve(action === 'xp.capstone-doc'
    ? { success: true, doc: DOC, card_approval: { state: 'approved', at: '2026-12-05T10:00:00Z', by_role: 'الإدارة' } }
    : action === 'xp.reviews' ? { success: true, capstones: [] } : { success: true })),
}));
vi.mock('./capstone-render.js', async (orig) => ({ ...(await orig()), capstoneEmbedHtml: () => Promise.resolve({ html: '<p>x</p>' }) }));
const { default: ExpertDecision } = await import('./screens/ExpertDecision.jsx');
const { cardApprovedAr } = await import('../../supabase/functions/leaders-api/labels.js');
const { dateAr } = await import('../../supabase/functions/leaders-api/capstone.js');

const read = (p) => readFileSync(p, 'utf8');
window.scrollTo = () => {};
let host, root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

describe('صفحة القرار: سطر اعتماد البطاقة', () => {
  it('«بطاقة المبادرة معتمدة في التاريخ من الإدارة» تحت العنوان', async () => {
    host = document.createElement('div'); document.body.append(host);
    root = createRoot(host);
    await act(async () => { root.render(<ExpertDecision pid="p1" onBack={() => {}} onOpen={() => {}} />); });
    await act(async () => { await Promise.resolve(); });
    const line = host.querySelector('[data-testid=xd-card-approved]');
    expect(line?.textContent).toBe(cardApprovedAr({ date: dateAr('2026-12-05T10:00:00Z'), role: 'الإدارة' }));
    expect(line.textContent).toMatch(/^بطاقة المبادرة معتمدة في .+ من الإدارة$/);
  });
});

describe('شارتا النوع في «قرارات تنتظرك» وملف المشارك', () => {
  it('شارة كل نوع بصنفه وتلميحه، والوثيقة بلون غير البطاقة بالرموز وحدها في الفاتح والداكن', () => {
    const portal = read('leaders-app/src/screens/ExpertPortal.jsx');
    expect(portal).toMatch(/className=\{`chip xpp-kind k-\$\{r\.kind\}`\}/);
    expect(portal).toMatch(/XP_QUEUE_AR\.kindHint\[r\.kind\]/);
    const css = read('leaders-app/src/styles.css');
    const rules = css.split('\n').filter((l) => l.includes('.chip.xpp-kind'));
    expect(rules.some((l) => l.startsWith('.chip.xpp-kind.k-doc'))).toBe(true);
    expect(rules.some((l) => l.startsWith(':root[data-theme="dark"]') && l.includes('.k-doc'))).toBe(true);
    for (const l of rules) expect(l).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
  it('ملف المشارك عند المستشار: سطر البطاقة من d.card بنصوص labels.js', () => {
    const file = read('leaders-app/src/screens/ExpertFile.jsx');
    expect(file).toMatch(/data-testid="xf-card-state"/);
    expect(file).toMatch(/cardApprovedAr\(\{ date: day\(d\.card\.at\), role: d\.card\.by_role \}\)/);
    expect(file).toMatch(/cardStateLineAr\(d\.card\.state\)/);
  });
});
