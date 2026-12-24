// معمارية الشريط (المرحلة 2 من تدقيق لوحة الإدارة): كل قسم في مجموعة واحدة، لا يضيع قسم ولا رابط قديم
import { describe, expect, it } from 'vitest';
import { FEATURE_TABS, GROUP_OF, groupOf, moreOpen, NAV_GROUPS, navGroups, navReady, TAB_ALIASES, TABS, TRIAL_GROUP } from './leaders-tabs.js';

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
  it('«كل الأقسام» مطوية افتراضيًا، ومفتوحة دائمًا والقسم المفتوح أو المنصة فيها، واختيار المدير يُحترم', () => {
    for (const k of [...NAV_GROUPS[0][1], 'contacts']) { expect(moreOpen(k, false), k).toBe(false); expect(moreOpen(k, true), k).toBe(true); }
    for (const k of [...NAV_GROUPS.slice(1).flatMap(([, keys]) => keys), 'matrix', 'planner']) expect(moreOpen(k, false), k).toBe(true);
  });
});

describe('مواضع الأقسام', () => {
  it('ما يُفتح كل يوم في «العمل اليومي»، والقراءة في «المتابعة»، والإعدادات في «التشغيل»', () => {
    for (const k of ['capstones', 'orgs', 'experts', 'payments', 'impact']) expect(GROUP_OF[k], k).toBe('العمل اليومي');
    for (const k of ['analytics', 'insight', 'progress', 'certs']) expect(GROUP_OF[k], k).toBe('المتابعة');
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
