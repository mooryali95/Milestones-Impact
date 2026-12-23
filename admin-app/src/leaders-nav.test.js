// معمارية الشريط (المرحلة 2 من تدقيق لوحة الإدارة): كل قسم في مجموعة واحدة، لا يضيع قسم ولا رابط قديم
import { describe, expect, it } from 'vitest';
import { FEATURE_TABS, GROUP_OF, groupOf, groupOpen, NAV_GROUPS, navGroups, navReady, TAB_ALIASES, TABS, TRIAL_GROUP } from './leaders-tabs.js';

// أقسام الشريط قبل المرحلة 2 (المجموعات الأربع السابقة): كل مفتاح منها يبقى رابطًا صالحًا
const OLD_KEYS = ['overview', 'insight', 'participants', 'hall', 'capstones', 'activities', 'experts', 'journey', 'book', 'handbook', 'katon', 'lab', 'assessment', 'content',
  'programs', 'orgs', 'tracks', 'levels', 'settings', 'ai', 'payments', 'impact', 'f360', 'certs', 'mailcenter', 'mail'];

describe('مجموعات الشريط', () => {
  it('خمس مجموعات بترتيبها (القائمة الجانبية الموحدة، 2026-12-22)', () => {
    expect(NAV_GROUPS.map(([g]) => g)).toEqual(['اليوم', 'الدفعات', 'الأثر', 'المحتوى', 'التشغيل']);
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
  it('«اليوم» و«الدفعات» مفتوحتان افتراضيًا وغيرهما مطوية، ومجموعة القسم المفتوح مفتوحة دائمًا، واختيار المدير يُحترم', () => {
    const keysOf = Object.fromEntries(NAV_GROUPS);
    expect(NAV_GROUPS.filter(([g, k]) => groupOpen(g, k, 'none', {})).map(([g]) => g)).toEqual(['اليوم', 'الدفعات']);
    const ops = keysOf['التشغيل'], now = keysOf['اليوم'];
    expect(groupOpen('التشغيل', ops, 'overview', { التشغيل: false })).toBe(false);
    expect(groupOpen('التشغيل', ops, 'mailcenter', {})).toBe(true);
    expect(groupOpen('التشغيل', ops, 'overview', { التشغيل: true })).toBe(true);
    expect(groupOpen('اليوم', now, 'mail', { اليوم: false })).toBe(false);
    expect(groupOpen('اليوم', now, 'overview', { اليوم: false })).toBe(true);
  });
});

describe('المرحلة 6: فصل التحليل العام ومواضع الأقسام', () => {
  it('التحليل العام قسم مستقل في «الأثر»، والرؤية الشاملة في «اليوم»', () => {
    expect(GROUP_OF.analytics).toBe('الأثر');
    expect(GROUP_OF.insight).toBe('اليوم');
    expect(GROUP_OF.progress).toBe('الدفعات');
    expect(GROUP_OF.capstones).toBe('الدفعات');
    expect(GROUP_OF.orgs).toBe('الدفعات');
    expect(GROUP_OF.handbook).toBe('المحتوى');
    expect(GROUP_OF.experts).toBe('الدفعات');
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
