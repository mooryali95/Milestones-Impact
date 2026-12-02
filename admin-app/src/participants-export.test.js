// تنزيل بيانات المشاركين (تصور 2026-12-01): مصفوفة الأدوار في المصدر الواحد، والحجب، وحجب التواصل في المصدّرات القائمة (المرحلة 1)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportColumns, exportPolicy, exportRows, pickGroups, readScope, toCsv } from '../../supabase/functions/leaders-api/participants-export.js';
import { contactFiltered } from './exports.js';
import { rosterExportCols } from './cohort-roster.js';
import { chosenColumns } from './exports.js';
import { LEADERS_ADMIN_LOGGED_READS, NO_REPLAY } from '../../supabase/functions/_shared/action-kinds.js';

describe('مصفوفة الأدوار', () => {
  it('المدير كل المجموعات، و«عرض فقط» بلا تواصل', () => {
    expect(exportPolicy({ kind: 'admin', role: 'admin' }).groups).toEqual(['identity', 'contact', 'levels', 'results', 'final', 'status', 'initiative']);
    expect(exportPolicy({ kind: 'admin', role: 'viewer' }).groups).not.toContain('contact');
    expect(exportPolicy({ kind: 'admin', role: 'super_admin' }).groups).toContain('contact');
    expect(exportPolicy({ kind: 'admin', role: null }).groups).not.toContain('contact');
    expect(exportPolicy({ kind: 'admin', role: 'new_role' }).groups).not.toContain('contact');
  });
  it('المنسق: لا نتائج ولا نهائية أبدًا، والتواصل والمستوى بصلاحيتيهما، والمستوى وحده بموافقة المشارك', () => {
    const all = exportPolicy({ kind: 'coordinator', perms: { scores: true, contact: true, activity: true } });
    expect(all.groups).toEqual(['identity', 'contact', 'levels', 'status']);
    expect(all.levelOnly && all.consent).toBe(true);
    expect(exportPolicy({ kind: 'coordinator', perms: {} }).groups).toEqual(['identity', 'status']);
  });
  it('مستشار الدفعة: المستوى والحالة بلا تواصل ولا نهائية', () => {
    const p = exportPolicy({ kind: 'advisor' });
    expect(p.groups).toEqual(['identity', 'levels', 'status', 'initiative']);
    expect(exportColumns(p.groups, p).map((c) => c.key)).not.toContain('leadership_score');
  });
  it('دور مجهول لا شيء', () => expect(exportPolicy({ kind: 'x' }).groups).toEqual([]));
});

describe('المجموعات والأعمدة والصفوف', () => {
  it('بلا طلب: المسموح عدا الحساس، والمطلوب يُحصر في المسموح', () => {
    expect(pickGroups(undefined, ['identity', 'contact', 'status'])).toEqual(['identity', 'status']);
    expect(pickGroups(['contact', 'final'], ['identity', 'contact'])).toEqual(['contact']);
  });
  // قرار المالك 2026-12-02: موافقة المشارك لم تعد شرطًا، فمستواه يصل منسق جهته بصلاحية المستويات
  it('المستوى يصل المنسق ولو لم يوافق المشارك، والصف باقٍ', () => {
    const policy = exportPolicy({ kind: 'coordinator', perms: { scores: true } });
    const cols = exportColumns(['identity', 'levels'], policy);
    const rows = exportRows({ people: [{ id: 'a', full_name: 'أ', org_share_consented_at: 'x' }, { id: 'b', full_name: 'ب' }],
      placements: [{ participant_id: 'a', dimension: 'impact', level: 'intermediate' }, { participant_id: 'b', dimension: 'impact', level: 'advanced' }] }, cols, policy);
    const i = cols.findIndex((c) => c.key === 'impact_level');
    expect(rows.map((r) => r[i])).toEqual(['متوسط', 'احترافي']);
    expect(rows).toHaveLength(2);
  });
  it('النطاق: المعرّفات تُتحقق ولها حد، والنطاق المجهول يُرفض', () => {
    expect(readScope({ scope: 'selected', ids: ['x'] }).error).toBeTruthy();
    expect(readScope({ scope: 'cohort' }).error).toBeTruthy();
    expect(readScope({}).scope).toBe('all');
    expect(readScope({ scope: 'weird' }).error).toBeTruthy();
  });
  it('CSV بـBOM وتهريب الاقتباس', () => {
    expect(toCsv(['أ'], [['x"y']])).toBe('﻿"أ"\r\n"x""y"');
  });
});

describe('المرحلة 1: التواصل في المصدّرات القائمة', () => {
  it('كشف متابعة الدفعة: البريد والجوال حساسان مطفآن افتراضيًا', () => {
    const cols = rosterExportCols({ date: (d) => d });
    expect(cols.filter((c) => c.sensitive).map((c) => c.key)).toEqual(['email', 'phone']);
    expect(chosenColumns(cols, null).map((c) => c.key)).not.toContain('email');
  });
  it('من لا يملك التواصل لا تصله أعمدته', () => {
    const cols = rosterExportCols({ date: (d) => d });
    expect(contactFiltered(cols, false).map((c) => c.key)).not.toContain('phone');
    expect(contactFiltered(cols, true)).toHaveLength(cols.length);
  });
  it('الشاشات تمرر canWrite إلى الزر، وأعمدة تواصلها موسومة', () => {
    for (const f of ['screens/Participants.jsx', 'screens/Orgs.jsx', 'screens/CohortRoster.jsx']) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(src, f).toContain('contact={canWrite}');
    }
  });
});

describe('التدقيق وأنواع الأفعال', () => {
  it('اطلاع مسجَّل لا يُعاد تلقائيًا', () => {
    expect(LEADERS_ADMIN_LOGGED_READS.has('admin.participants-export')).toBe(true);
    for (const a of ['admin.participants-export', 'coord.participants-export', 'xp.participants-export']) expect(NO_REPLAY.has(a), a).toBe(true);
  });
});

describe('إكمال التنزيل (2026-12-01)', async () => {
  const M = await import('../../supabase/functions/leaders-api/participants-export.js');
  it('اسم الملف: الملف والنطاق اللاتيني المنظَّف والتاريخ، والعربي يسقط (Chromium يرفضه)', () => {
    const d = new Date('2026-12-01T10:00:00Z');
    expect(M.exportFileName('ParticipantsData', 'هيئة أ/فرع: "ب"', d)).toBe('ParticipantsData_2026-12-01');
    expect(M.exportFileName('Cohort', 'Ambassadors 2026/Spring', d)).toBe('Cohort_Ambassadors-2026-Spring_2026-12-01');
    expect(M.exportFileName('Cohort', '', d)).toBe('Cohort_2026-12-01');
  });
  it('رفض صريح حين تكون كل المطلوبات خارج الصلاحية', () => {
    expect(M.deniedAll(['levels'], ['identity', 'status'])).toBe('صلاحيتك لا تشمل المستويات');
    expect(M.deniedAll(['levels', 'identity'], ['identity'])).toBeNull();
    expect(M.deniedAll(undefined, ['identity'])).toBeNull();
  });
  it('سطر ما لا يصله الدور', () => {
    expect(M.withheldLine({ kind: 'admin', role: 'viewer' })).toBe('التواصل لمن له صلاحية التعديل');
    expect(M.withheldLine({ kind: 'admin', role: 'admin' })).toBe('');
    expect(M.withheldGroups({ kind: 'coordinator', perms: { contact: true } }).map((g) => g.key)).toEqual(['levels', 'results', 'final', 'initiative']);
  });
  it('الحضور «حضر X من Y» والنمو رقم', () => {
    const cols = M.exportColumns(['status', 'results'], M.exportPolicy({ kind: 'admin', role: 'admin' }));
    const rows = M.exportRows({ people: [{ id: 'a' }, { id: 'b' }], attendance: { a: { count: 2, total: 5 }, b: { count: 0, total: 0 } },
      compare: { a: { dimensions: [{ dimension: 'impact', composite_pre: 50, composite_post: 62.5, change: 12.5 }] } } }, cols, { consent: false });
    const at = cols.findIndex((c) => c.key === 'attendance');
    const g = cols.findIndex((c) => c.key === 'impact_growth');
    expect(rows.map((r) => r[at])).toEqual(['حضر 2 من 5', null]);
    expect(typeof rows[0][g]).toBe('number');
  });
});
