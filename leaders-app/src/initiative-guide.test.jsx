// @vitest-environment jsdom
// رابط «دليل بناء الوثيقة خطوة بخطوة» في صفحة «مبادرتي»: لمن يظهر، وأي نسخة، وأين يُعرض في بطاقة البداية (FirstOpen)،
// وأن الملفين في /media ومسجلان في البيان، وأن عامل الخدمة لا يمس /media.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import FirstOpen from './FirstOpen.jsx';
import { GUIDE_FILES, GUIDE_LABEL, GUIDE_NARROW, guideApplies, initiativeGuide } from './initiative-guide.js';
import { readManifest } from '../../scripts/ops/media-manifest.mjs';
import { trackManifest } from '../../supabase/functions/leaders-api/track-manifest.js';

const root = join(import.meta.dirname, '..', '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const BEGINNER = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
const LINES = ['سطر أول', 'سطر ثانٍ'];
const html = (props) => renderToStaticMarkup(<FirstOpen title="عنوان" lines={LINES} {...props} />);
const GUIDE = initiativeGuide(BEGINNER, false);

describe('لمن يظهر الدليل وأي نسخة', () => {
  it('التأسيسي في الأطر الثلاثة وحده، من مستويات بيان المسار', () => {
    expect(guideApplies(trackManifest('M1I1L1').levels)).toBe(true);
    for (const k of ['M2I1L1', 'M1I2L1', 'M1I1L2', 'M1I1L3', 'M2I2L2', 'M3I3L3']) expect(guideApplies(trackManifest(k).levels), k).toBe(false);
    // بلا مسار معروف لا دليل
    expect(guideApplies(trackManifest(null).levels)).toBe(false);
    expect(initiativeGuide(null)).toBeNull();
    expect(initiativeGuide({ ...BEGINNER, impact: 'intermediate' }, true)).toBeNull();
  });
  it('نسخة الهاتف للشاشة الضيقة ونسخة الحاسوب لغيرها، بالتسمية نفسها', () => {
    expect(initiativeGuide(BEGINNER, true)).toEqual({ href: '/media/initiative-guide-mobile-v1.pdf', label: 'دليل بناء الوثيقة خطوة بخطوة' });
    expect(initiativeGuide(BEGINNER, false)).toEqual({ href: '/media/initiative-guide-desktop-v1.pdf', label: GUIDE_LABEL });
    expect(initiativeGuide(BEGINNER).href).toBe(GUIDE_FILES.desktop);
  });
  it('حد الجوال هو حد شريط التبويب السفلي في styles.css', () => {
    expect(GUIDE_NARROW).toBe('(max-width: 759px)');
    expect(read('leaders-app/src/styles.css')).toMatch(/@media \(max-width:759px\)\{:root:has\(\.tabbar\)/);
  });
  it('صفحة المبادرة تمرر الدليل من مستويات البيان، والمسارات في الوحدة وحدها', () => {
    const c = read('leaders-app/src/screens/Capstone.jsx');
    expect(c).toMatch(/<FirstOpen id="capstone"[^>]*guide=\{initiativeGuide\(manifestOf\(d\)\.levels, guideNarrow\(\)\)\}/);
    for (const f of ['leaders-app/src/screens/Capstone.jsx', 'leaders-app/src/FirstOpen.jsx']) expect(read(f)).not.toContain('initiative-guide-');
    // الكتاب والقاعة بلا دليل
    for (const f of ['Handbook', 'Hall']) expect(read(`leaders-app/src/screens/${f}.jsx`)).not.toMatch(/<FirstOpen[^>]*guide=/);
  });
  it('لا تتبع للنقرات: رابط عادي بلا معالج', () => {
    expect(read('leaders-app/src/FirstOpen.jsx')).not.toMatch(/first-open-guide[^>]*onClick/);
    expect(read('leaders-app/src/initiative-guide.js')).not.toMatch(/\bcall\(|fetch\(|sendBeacon/);
  });
});

describe('الرابط في بطاقة البداية', () => {
  beforeEach(() => localStorage.clear());
  const LINK = /<a class="link small first-open-guide" href="\/media\/initiative-guide-desktop-v1\.pdf" target="_blank" rel="noopener" data-first-open-guide="capstone">.*?دليل بناء الوثيقة خطوة بخطوة <span class="chip">PDF<\/span><span class="sr-only"> \(يفتح في تبويب جديد\)<\/span><\/a>/;
  it('في البطاقة المفتوحة أول مرة', () => {
    const h = html({ id: 'capstone', guide: GUIDE, me: { submitted: false, readiness: 0 } });
    expect(h).toContain('class="banner mist first-open"');
    expect(h).toMatch(LINK);
    expect(h.match(/<a /g)).toHaveLength(1);
  });
  it('بجوار سطر الطي لا داخله، بعد الإغلاق أو التقاعد', () => {
    const retired = html({ id: 'capstone', guide: GUIDE, me: { submitted: true, readiness: 40 } });
    localStorage.setItem('mi_leaders_first_capstone', 'true');
    const closed = html({ id: 'capstone', guide: GUIDE, me: { submitted: false, readiness: 0 } });
    for (const h of [retired, closed]) {
      expect(h).toMatch(/^<div class="first-open-row"><details class="first-open-fold small" data-first-open-fold="capstone">/);
      expect(h).toMatch(LINK);
      expect(h.indexOf('</details>')).toBeLessThan(h.indexOf('first-open-guide'));
    }
  });
  it('بلا guide تُعرض الشاشات كما كانت', () => {
    for (const id of ['capstone', 'handbook', 'hall']) {
      localStorage.clear();
      const open = html({ id, me: {} });
      expect(open).toMatch(/^<div class="banner mist first-open" role="note">/);
      localStorage.setItem(`mi_leaders_first_${id}`, 'true');
      const fold = html({ id, me: {} });
      expect(fold).toBe(`<details class="first-open-fold small" data-first-open-fold="${id}"><summary>كيف تعمل هذه الصفحة؟</summary><b>عنوان</b><ol class="small"><li>سطر أول</li><li>سطر ثانٍ</li></ol></details>`);
      for (const h of [open, fold]) { expect(h).not.toContain('first-open-guide'); expect(h).not.toContain('first-open-row'); expect(h).not.toContain('PDF'); }
    }
    expect(html({ id: 'capstone', guide: null, me: {} })).not.toContain('first-open-guide');
  });
});

describe('ملفا الدليل في /media', () => {
  it('موجودان في المصدر بترويسة PDF، ومسجلان في البيان، ويطابقان الأصل في docs', () => {
    const m = readManifest();
    for (const [kind, href] of Object.entries(GUIDE_FILES)) {
      const name = href.replace('/media/', '');
      const file = join(root, 'leaders-app/public', href);
      expect(existsSync(file), name).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(m.files[name], name).toMatch(/^[0-9a-f]{64}$/);
      expect(bytes.equals(readFileSync(join(root, `docs/journey/initiative-guide/initiative-guide-${kind}.pdf`))), name).toBe(true);
    }
  });
  it('عامل الخدمة يترك /media للشبكة، فلا يُحفظ PDF مفتوح في تبويب مكان صفحة التطبيق', () => {
    const sw = read('leaders-app/public/sw.js');
    const ctx = { URL };
    vm.createContext(ctx);
    vm.runInContext(`${sw}\n;globalThis.__p = { networkOnly };`, ctx);
    for (const href of Object.values(GUIDE_FILES)) expect(ctx.__p.networkOnly(href)).toBe(true);
    for (const p of ['/', '/assets/index-abc.js', '/fonts/x.woff2', '/mediax']) expect(ctx.__p.networkOnly(p)).toBe(false);
    expect(sw).toMatch(/isRange\(req\) \|\| networkOnly\(url\.pathname\)\) return;/);
  });
});
