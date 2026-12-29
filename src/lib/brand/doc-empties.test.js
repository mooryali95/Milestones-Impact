// «الوثيقة» على الشاشة بالحقول الفارغة (empties): الحقل المطلوب الفارغ سطر باهت باسمه ومرساته، فيقع رابط الفجوة عليه.
// الحارس: كل ما سوى إطارات الفريق على الشاشة (التصدير والطباعة والمشارك والجهة والمعتمدة) لا يتغير حرفًا
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EXPORT_PRESETS, finalDocument, renderInitiative } from './institutional.js';
import { capstoneReport, chapterHtml } from './capstone.js';
import { EXAMPLES } from '../../../supabase/content/initiative-guide/v1/examples.js';
import { cleanDoc, REASONS } from '../../../supabase/functions/leaders-api/doc-quality.js';

// وثيقة التجربة: مثال محلول حي، فيه حقول مطلوبة فارغة وفصل مسودة مخفي بلا قيم كما يرسله الخادم للخبير
const clone = (x) => JSON.parse(JSON.stringify(x));
/** @param {{ approved?: boolean }} [o] */
function gapFixture({ approved = false } = {}) {
  const ex = clone(EXAMPLES[0]);
  ex.meta = { ...(ex.meta || {}), example: false, status: approved ? 'approved' : 'submitted', ...(approved ? { approved_at: '2026-11-01T09:00:00Z' } : {}) };
  const secs = ex.sections.filter((s) => s.key !== 'initiative-charter');
  // أول حقل نصي في فصلين يُفرغ، وفصل ثالث مسودة مخفية بلا قيم كما يرسلها الخادم للخبير
  let n = 0;
  for (const s of secs) {
    const f = (s.fields || []).find((x) => x.type !== 'table' && x.required !== false && String(x.value ?? '').trim());
    if (f && n < 2) { f.value = ''; n += 1; }
  }
  const h = secs[secs.length - 2];
  h.draft_hidden = true;
  h.fields = h.fields.map((f) => ({ ...f, value: null }));
  return ex;
}

const h = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
// الوقت ثابت: غير المعتمدة تحمل وقت الرسم
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T09:00:00Z')); });
afterAll(() => { vi.useRealTimers(); });
// بصمات الرسم قبل إضافة الخيار (2026-12-18): بلا { empties } لا يتغير شيء. حُدّثت 2026-12-21 للفتحة في «مَعلم» وحدها
// (تُحقق منه: بنزع الفتحة من الرسم تعود البصمات السابقة حرفًا)، ثم 2026-12-29 لتعريفات المسرد الأربعة في ملحق المصطلحات
// (تُحقق منه: بالتعريفات السابقة تعود البصمات حرفًا، والنسخة المرسلة والنهائية لم تتغير)
const BEFORE = {"working":"fff8bfe85fb4b4d0","institutional":"84ab1040ca2080d6","reader":"84ab1040ca2080d6","external":"a9f87f7167777ba2","final":"9d103873304c696a","cap":"edac9e5fcd7e150a","working:ap":"fafffb8197d64d91","institutional:ap":"ad507c4cd60ce3d1","reader:ap":"ad507c4cd60ce3d1","external:ap":"302cdebc01705182","final:ap":"238bbcfbe466e5e0","cap:ap":"385ae4cd8ebafd1c"};

function outputs(extra = {}) {
  const out = {};
  for (const ap of [false, true]) {
    const d = gapFixture({ approved: ap });
    const t = ap ? ':ap' : '';
    for (const k of ['working', 'institutional', 'reader', 'external']) out[`${k}${t}`] = h(renderInitiative(d, k, k === 'external' ? { ...extra } : { annex: true, ...extra }));
    out[`final${t}`] = h(finalDocument(d, { ...EXPORT_PRESETS.send, ...extra }));
    out[`cap${t}`] = h(capstoneReport(d));
  }
  return out;
}

describe('empties: الحارس', () => {
  it('بلا الخيار: الرسم كما كان حرفًا في كل الأنواع والتصدير والمعتمدة', () => {
    expect(outputs()).toEqual(BEFORE);
  });
  it('الخيار لا يمس الجهة ولا التصدير ولا المعتمدة', () => {
    const o = outputs({ empties: true });
    for (const k of ['external', 'final', 'cap', 'working:ap', 'institutional:ap', 'reader:ap', 'external:ap', 'final:ap', 'cap:ap']) expect(o[k], k).toBe(BEFORE[k]);
  });
  it('مسارات التصدير والطباعة وعرض المشارك والجهة لا تمرر empties', () => {
    const roots = ['shared', 'src', 'leaders-app/src', 'admin-app/src', 'supabase/functions'];
    // العارض نفسه (institutional.js) وغلافه (capstone-render.js) يمرران الخيار داخليًا لمن طلبه وحده، ويحجبه عن 'external'
    const allowed = new Set(['src/lib/brand/institutional.js', 'shared/capstone-render.js', 'admin-app/src/GapInspect.jsx', 'leaders-app/src/screens/ExpertDecision.jsx', 'leaders-app/src/screens/SupervisorDecision.jsx', 'leaders-app/src/screens/CapstoneReview.jsx', 'admin-app/src/screens/Capstones.jsx']);
    const hits = [];
    const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (n === 'node_modules') continue; if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|ts)$/.test(n) && !/\.test\./.test(n) && !/_test\.ts$/.test(n)) { const s = readFileSync(p, 'utf8'); if (/empties:\s*(true|!)/.test(s)) hits.push(p); } } };
    for (const r of roots) walk(r);
    expect(hits.filter((p) => !allowed.has(p))).toEqual([]);
    // والمسموح لهم يمررونه لإطار العرض (capstoneEmbedHtml) أو القارئ (chapterHtml) وحدهما، لا لتنزيل
    for (const p of [...allowed].filter((x) => !x.startsWith('src/') && !x.startsWith('shared/'))) for (const line of readFileSync(p, 'utf8').split('\n').filter((l) => /empties:\s*(true|!)/.test(l))) expect(line, p).toMatch(/capstoneEmbedHtml|chapterHtml/);
  });
});

describe('empties: الرسم', () => {
  const d = gapFixture();
  const hidden = d.sections.find((s) => s.draft_hidden);
  const emptied = d.sections.filter((s) => !s.draft_hidden && s.key !== 'initiative-charter').flatMap((s) => (s.fields || []).filter((f) => f.type !== 'table' && f.value === '').map((f) => [s, f])).slice(0, 2);
  for (const kind of ['working', 'reader']) {
    it(`${kind}: الحقل المطلوب الفارغ بمرساته واسمه و«${REASONS.empty}»`, () => {
      const { body } = renderInitiative(d, kind, { annex: true, empties: true });
      const base = renderInitiative(d, kind, { annex: true }).body;
      let n = 0;
      for (const [s, f] of emptied) {
        const id = `id="sec-${s.key}-${f.key}"`;
        if (!body.includes(id)) continue;
        n += 1;
        expect(base.includes(id), id).toBe(false);
        const at = body.indexOf(id);
        const div = body.slice(body.lastIndexOf('<div', at), body.indexOf('</div>', at));
        expect(div).toContain('cp-f-empty');
        expect(div).toContain(`data-sec="${s.key}"`);
        expect(div).toContain(`data-field="${f.label}"`);
        expect(div).toContain(REASONS.empty);
      }
      if (kind === 'working') expect(n).toBeGreaterThan(0);
      // فصل المسودة المخفي بلا مراسٍ فارغة
      expect(body).not.toMatch(new RegExp(`cp-f-empty" id="sec-${hidden.key}-`));
    });
  }
  it('الحقل الاختياري الفارغ لا يُرسم', () => {
    const x = gapFixture();
    const s = x.sections.find((y) => !y.draft_hidden && y.key !== 'initiative-charter' && (y.fields || []).some((f) => f.type !== 'table'));
    const f = s.fields.find((y) => y.type !== 'table');
    f.value = ''; f.required = false;
    expect(renderInitiative(x, 'working', { empties: true }).body).not.toContain(`id="sec-${s.key}-${f.key}"`);
    expect(chapterHtml(x, s.key, { empties: true })).not.toContain(`id="sec-${s.key}-${f.key}"`);
  });
  it('قارئ الفصل: المسودة المخفية لا تحمل فراغات ولو مُرر الخيار', () => {
    expect(chapterHtml(d, hidden.key, { empties: true })).not.toContain('cp-f-empty');
    expect(cleanDoc(d, { keep: true }).doc.sections.find((s) => s.key === hidden.key)?.draft_hidden).toBe(true);
  });
});
