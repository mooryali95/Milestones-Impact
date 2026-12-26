// معمارية الشريط (المرحلة 2 من تدقيق لوحة الإدارة): كل قسم في مجموعة واحدة، لا يضيع قسم ولا رابط قديم
import { describe, expect, it } from 'vitest';
import { FEATURE_TABS, EXTRA_TABS, GROUP_OF, groupOf, NAV_GROUPS, navGroups, navReady, navTab, resolveTab, TAB_ALIASES, TAB_LABEL, TABS, TRIAL_GROUP } from './leaders-tabs.js';

// أقسام الشريط قبل المرحلة 2 (المجموعات الأربع السابقة): كل مفتاح منها يبقى رابطًا صالحًا
const OLD_KEYS = ['overview', 'insight', 'participants', 'hall', 'capstones', 'activities', 'experts', 'journey', 'book', 'handbook', 'katon', 'lab', 'assessment', 'content',
  'programs', 'orgs', 'tracks', 'levels', 'settings', 'ai', 'payments', 'impact', 'f360', 'certs', 'mailcenter', 'mail'];

describe('مجموعات الشريط', () => {
  it('العمل اليومي أولًا، ثم ثلاث مجموعات تحت «كل الأقسام» (تصميم الإدارة 2026-12-24)', () => {
    expect(NAV_GROUPS.map(([g]) => g)).toEqual(['العمل اليومي', 'المتابعة', 'المحتوى', 'التشغيل']);
    expect(NAV_GROUPS[0][1]).toEqual(['overview', 'participants', 'capstones', 'programs', 'orgs', 'activities', 'experts', 'payments', 'impact', 'mailcenter']);
  });
  it('كل قسم في مجموعة واحدة بالضبط، ولا قسم في مجموعة بلا شاشة', () => {
    const all = NAV_GROUPS.flatMap(([, k]) => k);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(TABS.map(([k]) => k).sort());
  });
  it('لا يختفي قسم قديم: كل مفتاح سابق ما زال قسمًا أو اسمًا بديلًا', () => {
    for (const k of OLD_KEYS) expect(GROUP_OF[k] || TAB_ALIASES[k], k).toBeTruthy();
    for (const k of Object.keys(TAB_ALIASES)) expect(GROUP_OF[TAB_ALIASES[k][0]]).toBeTruthy();
  });
  it('كل رابط قديم يفتح قسمه، والبند المضاء بنده', () => {
    for (const [tab, open, lit] of [['impact', 'impact', 'impact'], ['analytics', 'analytics', 'impact'], ['certificates', 'certs', 'certs'], ['certs', 'certs', 'certs'], ['insight', 'insight', 'insight'],
      ['progress', 'progress', 'progress'], ['mail', 'mail', 'mail'], ['mailcenter', 'mailcenter', 'mailcenter'], ['book', 'book', 'book'], ['handbook', 'handbook', 'handbook'],
      ['waiting', 'waiting', 'overview'], ['stuck', 'stuck', 'overview'], ['review', 'review', 'overview'], ['guidance', 'ai', 'ai'], ['لا قسم', 'overview', 'overview']]) {
      const r = resolveTab({ tab }, true);
      expect([r.tab, navTab(r.tab)], tab).toEqual([open, lit]);
    }
  });
  it('الأسماء المعتمدة 2026-12-26، ولا اسمين متطابقين', () => {
    expect(['impact', 'insight', 'progress', 'mailcenter', 'mail', 'handbook', 'book'].map((k) => TAB_LABEL[k])).toEqual(['الأثر والتحليل', 'مواضع التعثر', 'تقدم الدفعات', 'البريد', 'قوالب البريد', 'تحرير الكتاب والاختبارات', 'مراجعة الكتاب وإصداره']);
    expect(new Set(Object.values(TAB_LABEL)).size).toBe(TABS.length + EXTRA_TABS.length);
  });
});

describe('مواضع الأقسام', () => {
  it('ما يُفتح كل يوم في «العمل اليومي»، والقراءة في «المتابعة»، والإعدادات في «التشغيل»', () => {
    for (const k of ['capstones', 'orgs', 'experts', 'payments', 'impact']) expect(GROUP_OF[k], k).toBe('العمل اليومي');
    for (const k of ['insight', 'progress', 'certs']) expect(GROUP_OF[k], k).toBe('المتابعة');
    // «مسار المشاركين» (analytics) تبويب في «الأثر والتحليل»: يُفتح برابطه وبنده المضاء بند القسم
    expect(GROUP_OF.analytics).toBeUndefined();
    expect(EXTRA_TABS.map(([k]) => k)).toContain('analytics');
    expect(GROUP_OF.handbook).toBe('المحتوى');
    expect(GROUP_OF.settings).toBe('التشغيل');
  });
});

describe('مجموعة القسم الواحدة للشريط والبحث (المرحلة 7)', () => {
  it('groupOf يطابق مجموعة الشريط لكل قسم مخفيًا أو ظاهرًا', () => {
    const hid = (k) => k === 'f360';
    for (const [g, keys] of navGroups(hid)) for (const k of keys) expect(groupOf(k, hid)).toBe(g);
    expect(groupOf('f360', hid)).toBe(TRIAL_GROUP);
  });
  it('أقسام الميزات تُحجب قبل وصول المفاتيح فلا يتبدل ترتيب الشريط', () => {
    for (const k of Object.keys(FEATURE_TABS)) { expect(navReady(k, false, 'home')).toBe(false); expect(navReady(k, true, 'home')).toBe(true); }
    expect(navReady('f360', false, 'f360')).toBe(true);
    expect(navReady('settings', false, 'home')).toBe(true);
  });
});
