// حارس المرحلة 4 من تقرير خبراء الوثيقة (المفردات والفخامة):
//   المسرد في TERMS، واسم حالة واحد بصيغة المؤنث من DOC_STATE_AR للمشارك والفريق والتصدير، وفعل «قدّم» وحده للوثيقة والبطاقة،
//   و«مستشارك» للمراجعة و«خبير» للاستشارة، وأفعال القرار مربوطة بالحالة، ومكوّن المقارنة على مستوى الكلمة، وتحسينات PDF،
//   وشبكة بطاقات الراعي. مقياس الخط والزوايا في scale-tokens.test.js.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DOC_ACTIONS_GLOSSARY_AR, DOC_STATE_AR, DOC_TERMS_AR, fmtNum, SUBMISSION_STATUS_STAFF_AR, TERMS, DOC_DECISION_AR } from '../../supabase/functions/leaders-api/labels.js';
import { fmtNum as fmtNumReview } from '../../supabase/functions/leaders-api/model-review.js';
import { DECISION_STAGE_AR, STATUS_TITLES, STATUS_TITLES_ADMIN } from '../../supabase/functions/leaders-api/capstone.js';
import { capstoneStage, INITIATIVE_STAGE_LABEL } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { DECISION_FORM_AR } from '../../supabase/functions/leaders-api/decision-form.js';
import { STATE_AR } from '../../supabase/content/initiative-guide/v1/spine.js';
import { diffCounts, diffCountsAr, wordDiff, WORD_DIFF_MAX_CELLS } from '../../supabase/functions/leaders-api/word-diff.js';
import FieldDiff from '../../shared/ui/FieldDiff.jsx';
import { capstoneReport } from '../../src/lib/brand/capstone.js';
import { BODY_ACCENT, institutionalReport } from '../../src/lib/brand/institutional.js';
import { embedAssets } from '../../src/lib/brand/pdf.js';
import { C } from '../../src/lib/brand/doc.js';
import { EXAMPLES } from '../../supabase/content/initiative-guide/v1/examples.js';
import { docFormFor } from '../../supabase/functions/leaders-api/doc-form.js';
import { exampleDoc } from './guide.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (s) => s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

describe('المسرد الواحد في TERMS', () => {
  it('كائن واحد باسم واحد', () => {
    expect(TERMS).toMatchObject({ submit: 'التقديم', initiative: 'المبادرة', chapter: 'فصل', unit: 'وحدة', card: 'بطاقة المبادرة', model: 'نموذج تعليمي', advisor: 'المستشار', yourAdvisor: 'مستشارك', expert: 'الخبير', leader: 'القائد' });
  });
  it('«ماذا تعني هذه الحالات؟» سطر لكل إجراء، والإعادة بفعل «أعد التقديم»', () => {
    expect(DOC_ACTIONS_GLOSSARY_AR.items.map(([k]) => k)).toEqual(['returned', 'change', 'resubmit', 'withdraw', 'update', 'appeal']);
    for (const [, , line] of DOC_ACTIONS_GLOSSARY_AR.items) expect(line).not.toMatch(/إرسال|تسليم|[—–]/);
    expect(read('leaders-app/src/screens/Capstone.jsx')).toMatch(/DOC_ACTIONS_GLOSSARY_AR\.items\.map/);
  });
});

describe('اسم حالة واحد بصيغة المؤنث للمشارك والفريق والتصدير', () => {
  it('STATUS_TITLES وSTATUS_TITLES_ADMIN مشتقان من DOC_STATE_AR، والمفاتيح باقية', () => {
    expect(Object.keys(STATUS_TITLES)).toEqual(['draft', 'submitted', 'returned', 'accepted', 'approved']);
    for (const k of Object.keys(STATUS_TITLES)) expect(STATUS_TITLES[k]).toBe(DOC_STATE_AR[k]);
    expect(STATUS_TITLES_ADMIN).toBe(STATUS_TITLES);
  });
  it('جدول المراحل وأعمدة الإدارة باسم واحد: «الحالة» و«المرحلة» لا تختلفان', () => {
    for (const st of ['draft', 'submitted', 'approved']) expect(capstoneStage({ status: st }).label).toBe(STATUS_TITLES[st]);
    expect(capstoneStage({ status: 'accepted' }).label).toBe(STATUS_TITLES.accepted);
    expect(capstoneStage({ status: 'returned' }).label).toBe(STATUS_TITLES.returned);
    expect(INITIATIVE_STAGE_LABEL.approved).toBe(STATUS_TITLES.approved);
    expect(INITIATIVE_STAGE_LABEL.returned).toBe(STATUS_TITLES.returned);
  });
  it('محايد بضمير الغائب: لا «مراجعتك» ولا «رحلتك» في جدول يُصدَّر، ولا صيغة مذكر', () => {
    for (const v of [...Object.values(STATUS_TITLES_ADMIN), SUBMISSION_STATUS_STAFF_AR.submitted]) expect(v).not.toMatch(/(مراجعتك|رحلتك|تقييمك)/);
    expect(STATUS_TITLES.approved).toBe('معتمدة');
    expect(Object.values(STATUS_TITLES)).not.toContain('معتمد');
  });
});

describe('فعل واحد «قدّم» للوثيقة والبطاقة', () => {
  it('سطر لوحة القرار وأسطر الإعادة', () => {
    for (const v of Object.values(DECISION_STAGE_AR)) expect(v).not.toMatch(/إرسال|يرسلها|تُرسل|أرسل المشارك/);
  });
  it('لا «أعد إرسال» ولا «سلّمها» للوثيقة أو البطاقة في المصادر', () => {
    const files = ['leaders-app/src/screens/Capstone.jsx', 'supabase/functions/leaders-api/capstone.js', 'supabase/functions/leaders-api/stuck.js', 'supabase/functions/leaders-api/capstone-change-request.js'];
    for (const p of files) expect(code(read(p)), p).not.toMatch(/أعد إرسال وثيقت|وسلّمها|سلّمها من جديد|ثم أرسلها/);
  });
});

describe('«مستشارك» للمراجعة و«خبير» للاستشارة', () => {
  it('ملاحظة المراجعة وقراءتها بلسان المستشار من مصدر واحد', () => {
    expect(DOC_TERMS_AR).toMatchObject({ openNote: 'افتح ملاحظة مستشارك', readByAdvisor: 'قرأه مستشارك', advisorNote: 'ملاحظة من مستشارك' });
    expect(STATE_AR.note).toBe('فيه ملاحظة من مستشارك');
    for (const p of ['leaders-app/src/screens/InitiativeMap.jsx', 'leaders-app/src/screens/Models.jsx', 'supabase/content/initiative-guide/v1/spine.js']) {
      expect(code(read(p)), p).not.toMatch(/قرأه خبيرك|ملاحظة من خبيرك|ملاحظة خبيرك/);
    }
    // الاستشارة تبقى خبيرًا
    expect(read('leaders-app/src/screens/Capstone.jsx')).toContain('اسأل خبيرًا');
  });
});

describe('أفعال القرار مربوطة بالحالة الناتجة', () => {
  it('الخبير والإدارة بالفعل نفسه', () => {
    expect(DECISION_FORM_AR).toMatchObject({ accept: 'قيّمها واعتمدها', sendAccept: 'قيّم واعتمد', acceptAdmin: 'قيّم واعتمد' });
    const admin = read('admin-app/src/screens/CapReview.jsx') + read('admin-app/src/screens/Capstones.jsx');
    expect(admin).toMatch(/DECISION_FORM_AR\.acceptAdmin/);
    expect(admin).not.toMatch(/'قبول واعتماد'/);
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).toMatch(/DECISION_FORM_AR\.doneAccept/);
    expect(read('leaders-app/src/screens/Sponsor.jsx')).not.toMatch(/وقبلها/);
  });
});

describe('الأرقام بصيغة واحدة', () => {
  it('fmtNum في labels.js، وmodel-review يعيدها', () => {
    expect(fmtNum(544500)).toBe('544,500');
    expect(fmtNumReview).toBe(fmtNum);
  });
  it('بوابة الجهة: لا % لاتينية ولا en-US، و«سجل مبادرات الجهة» لا «محفظة»', () => {
    const s = code(read('leaders-app/src/screens/OrgPortal.jsx'));
    expect(s).not.toMatch(/\$\{v\}%|response_pct\}%|avg_progress \?\? 0\}%|(?<!\$)\{p\.progress \?\? 0\}%|toLocaleString\('en-US'\)|محفظة مبادرات|مشاريع حقيقية/);
    expect(s).toContain('سجل مبادرات الجهة');
  });
});

describe('مكوّن المقارنة على مستوى الكلمة', () => {
  it('الحذف والإضافة بالكلمة، والنص يعود كما هو', () => {
    const p = wordDiff('نبدأ بالتجربة في فرعين خلال الربع الأول', 'نبدأ بالتجربة في ثلاثة فروع خلال الربع الأول');
    expect(p.filter((x) => x.t !== 'ins').map((x) => x.s).join('')).toBe('نبدأ بالتجربة في فرعين خلال الربع الأول');
    expect(p.filter((x) => x.t !== 'del').map((x) => x.s).join('')).toBe('نبدأ بالتجربة في ثلاثة فروع خلال الربع الأول');
    expect(p.map((x) => x.t)).toEqual(['same', 'del', 'ins', 'same']);
    expect(diffCounts(p)).toEqual({ del: 1, ins: 2 });
    expect(diffCountsAr(diffCounts(p))).toBe('المحذوف: كلمة واحدة · المضاف: كلمتان');
    expect(diffCountsAr({ del: 0, ins: 0 })).toBe('لم يتغيّر النص');
  });
  it('الفارغ والطويل: لا تجمّد، بل حذف ثم إضافة', () => {
    expect(wordDiff('', 'نص جديد')).toEqual([{ t: 'ins', s: 'نص جديد' }]);
    const big = (w) => Array.from({ length: 600 }, (_, i) => `${w}${i}`).join(' ');
    expect(600 * 600).toBeGreaterThan(WORD_DIFF_MAX_CELLS);
    expect(wordDiff(big('a'), big('b')).map((x) => x.t)).toEqual(['del', 'ins']);
  });
  it('الخبير والإدارة يعرضانه بدل فقرتي «قبل/بعد»', () => {
    const xp = read('leaders-app/src/screens/CapstoneReview.jsx');
    expect(xp.match(/<FieldDiff /g)).toHaveLength(3);
    expect(xp).not.toMatch(/>قبل: \{valueText/);
    const ad = read('admin-app/src/screens/Capstones.jsx');
    expect(ad.match(/<FieldDiff /g)).toHaveLength(3);
    expect(ad).not.toMatch(/<th>قبل<\/th><th>بعد<\/th>/);
  });
});

describe('FieldDiff في المتصفح', () => {
  let host; let root;
  beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  it('سطر واحد بالمحذوف مشطوبًا والمضاف مسطّرًا، والنصان كاملان بزر', async () => {
    await act(async () => root.render(<FieldDiff before="خطة قديمة" after="خطة جديدة" />));
    expect(host.querySelector('del').textContent).toContain('قديمة');
    expect(host.querySelector('ins').textContent).toContain('جديدة');
    expect(host.querySelector('del .sr-only').textContent).toBe('حُذف: ');
    const btn = host.querySelector('button');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    await act(async () => btn.click());
    expect(host.querySelector('del')).toBeNull();
    expect(host.textContent).toContain('خطة قديمة');
    expect(host.textContent).toContain('خطة جديدة');
  });
});

describe('ملف PDF: نسخ للمتن وكوفي للعناوين، ولا صفحات نصف فارغة، والقرار بمربعات', () => {
  const doc = (status = 'submitted') => {
    const d0 = exampleDoc(EXAMPLES[0]);
    return { ...d0, review: null, sponsor: null, meta: { ...d0.meta, example: false, status, version: 2, ref: 'MI-CP-0042', org: { name: 'هيئة', logo: null, color: '#1F6F8B' }, participant: { name: 'سارة' }, track_key: 'M2I2L2', doc_form: docFormFor({ track: 'M2I2L2' }) } };
  };
  it('خط المتن النسخي معرّف ومطبق على نص القراءة، والعناوين تبقى كوفية', () => {
    const r = capstoneReport(doc());
    const html = typeof r === 'string' ? r : r.body;
    expect(html).toMatch(/@font-face \{ font-family: 'MI Naskh';[^}]*Amiri-400-arabic\.woff2/);
    expect(html).toMatch(/\.cp-p, \.points li[^{]*\{ font-family: 'MI Naskh'/);
    expect(html).not.toMatch(/h2[^{}]*\{[^}]*MI Naskh/);
  });
  it('الميثاق والمسوّغات وخطة الانطلاق والمسرد تكمل في الصفحة نفسها بحاجز لين، في كل النسخ', () => {
    const r = capstoneReport(doc());
    const html = typeof r === 'string' ? r : r.body;
    for (const k of ['charter', 'case', 'launch', 'glossary']) expect(html, k).not.toContain(`cp-anchor cp-np" id="ch-${k}"`);
    expect(html).toContain('<i class="cp-keep" aria-hidden="true"></i>');
    expect(html).toContain('cp-anchor cp-np" id="ch-toc"');
  });
  it('المؤسسية: الخيارات مربعات بسطر توقيع، ولا DRAFT لاتيني مكرر، ولون الجهة على الغلاف وحده، والعنوان الصغير عربي', () => {
    const r = institutionalReport(doc(), { decision: true });
    expect(r.blocked).toBeFalsy();
    expect(r.meta.control).not.toMatch(/DRAFT/);
    expect(r.body).toMatch(/<ul class="in-choices"><li><i aria-hidden="true"><\/i>اعتماد<\/li>/);
    expect(r.body).toContain(DOC_DECISION_AR.signature);
    expect(r.body).toContain(`--acc: ${C.gold};`);
    expect(BODY_ACCENT).toBe(C.gold);
    expect(r.body).not.toContain('--acc: #1F6F8B');
    expect(DOC_DECISION_AR.eyebrow).toBe('ملخص القرار');
  });
  it('embedAssets يضمّن خطوط /fonts المعرّفة في أنماط الوثيقة نفسها', async () => {
    const out = await embedAssets("<style>@font-face { src: url(/fonts/Amiri-400-arabic.woff2) format('woff2'); }</style>", async (p, as) => (as === 'data' ? `data:font/woff2;base64,${p.length}` : ''));
    expect(out).toContain('url(data:font/woff2;base64,');
    expect(out).not.toContain('/fonts/Amiri');
  });
});

describe('شبكة بطاقات الراعي', () => {
  it('أربع في صف واثنتان في الهاتف، والقيمة أكبر من عنوانها', () => {
    const css = read('leaders-app/src/styles.css');
    expect(css).toMatch(/\.sp-meta \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{ \.sp-meta \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
    expect(css).toMatch(/\.sp-meta dd \{[^}]*font-size: var\(--fs-title\)/);
    expect(read('leaders-app/src/screens/Sponsor.jsx')).toMatch(/fmtNum\(Math\.round\(data\.doc\.cost\.withContingency\)\)/);
  });
});
