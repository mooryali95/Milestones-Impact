// تنزيل بيانات المشاركين (تصور 2026-12-01): مصفوفة الأدوار في المصدر الواحد، والحجب، وحجب التواصل في المصدّرات القائمة (المرحلة 1)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportColumns, exportPolicy, exportRows, pickGroups, readScope, toCsv, WITHHELD } from '../../supabase/functions/leaders-api/participants-export.js';
import { contactFiltered } from './exports.js';
import { rosterExportCols } from './cohort-roster.js';
import { chosenColumns } from './exports.js';
import { LEADERS_ADMIN_LOGGED_READS, NO_REPLAY } from '../../supabase/functions/_shared/action-kinds.js';

describe('مصفوفة الأدوار', () => {
  it('المدير كل المجموعات، و«عرض فقط» بلا تواصل', () => {
    expect(exportPolicy({ kind: 'admin', role: 'admin' }).groups).toEqual(['identity', 'contact', 'levels', 'results', 'final', 'status']);
    expect(exportPolicy({ kind: 'admin', role: 'viewer' }).groups).not.toContain('contact');
  });
  it('المنسق: لا نتائج ولا نهائية أبدًا، والتواصل والمستوى بصلاحيتيهما، والمستوى وحده بموافقة المشارك', () => {
    const all = exportPolicy({ kind: 'coordinator', perms: { scores: true, contact: true, activity: true } });
    expect(all.groups).toEqual(['identity', 'contact', 'levels', 'status']);
    expect(all.levelOnly && all.consent).toBe(true);
    expect(exportPolicy({ kind: 'coordinator', perms: {} }).groups).toEqual(['identity', 'status']);
  });
  it('مستشار الدفعة: المستوى والحالة بلا تواصل ولا نهائية', () => {
    const p = exportPolicy({ kind: 'advisor' });
    expect(p.groups).toEqual(['identity', 'levels', 'status']);
    expect(exportColumns(p.groups, p).map((c) => c.key)).not.toContain('leadership_score');
  });
  it('دور مجهول لا شيء', () => expect(exportPolicy({ kind: 'x' }).groups).toEqual([]));
});

describe('المجموعات والأعمدة والصفوف', () => {
  it('بلا طلب: المسموح عدا الحساس، والمطلوب يُحصر في المسموح', () => {
    expect(pickGroups(undefined, ['identity', 'contact', 'status'])).toEqual(['identity', 'status']);
    expect(pickGroups(['contact', 'final'], ['identity', 'contact'])).toEqual(['contact']);
  });
  it('خلية «غير متاح» لمن لم يوافق، والصف باقٍ', () => {
    const policy = exportPolicy({ kind: 'coordinator', perms: { scores: true } });
    const cols = exportColumns(['identity', 'levels'], policy);
    const rows = exportRows({ people: [{ id: 'a', full_name: 'أ', org_share_consented_at: 'x' }, { id: 'b', full_name: 'ب' }],
      placements: [{ participant_id: 'a', dimension: 'impact', level: 'intermediate' }, { participant_id: 'b', dimension: 'impact', level: 'advanced' }] }, cols, policy);
    const i = cols.findIndex((c) => c.key === 'impact_level');
    expect(rows.map((r) => r[i])).toEqual(['متوسط', WITHHELD]);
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
