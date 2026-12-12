// طلب تعديل البطاقة المعتمدة (طلبات إعادة الفتح، المرحلة ب): قواعد الطلب والقرار، والإغلاق على الإعادة المباشرة
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD_REOPEN_AR, decisionError, reopenState, reopenView, requestError } from '../../supabase/functions/leaders-api/card-reopen.js';
import { waitingAction } from './xp-triage.js';
import { queueItemsFor } from '../../supabase/functions/leaders-api/peer.js';
import { OVERVIEW_KINDS } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { AUDIT_AR } from '../../supabase/functions/leaders-api/observations.js';

const approved = { status: 'reviewed' };

describe('الطلب', () => {
  it('يجوز للبطاقة المعتمدة والوثيقة لم تُقدَّم', () => {
    expect(requestError({ card: approved, docStatus: 'draft', pending: null })).toBe(null);
    expect(requestError({ card: approved, docStatus: null, pending: null })).toBe(null);
    expect(requestError({ card: approved, docStatus: 'returned', pending: null })).toBe(null);
  });
  it('يُرد إن كانت الوثيقة عند المراجعة أو بعدها، أو البطاقة غير معتمدة، أو طلب معلّق', () => {
    for (const s of ['submitted', 'accepted', 'approved']) expect(requestError({ card: approved, docStatus: s })).toBe('doc_locked');
    expect(requestError({ card: { status: 'returned' }, docStatus: 'draft' })).toBe('not_approved');
    expect(requestError({ card: null, docStatus: 'draft' })).toBe('not_approved');
    expect(requestError({ card: approved, docStatus: 'draft', pending: { id: 1 } })).toBe('pending');
  });
  it('كل سبب رد له نص', () => {
    for (const k of ['doc_locked', 'not_approved', 'pending', 'none', 'decision', 'reject_note', 'admin_reason']) expect(CARD_REOPEN_AR[k]).toBeTruthy();
  });
});

describe('القرار', () => {
  const base = { pending: { id: 'r' }, card: approved, docStatus: 'draft' };
  it('الفتح يجوز والإبقاء يشترط سببًا للمشارك', () => {
    expect(decisionError({ ...base, decision: 'approve' })).toBe(null);
    expect(decisionError({ ...base, decision: 'reject' })).toBe('reject_note');
    expect(decisionError({ ...base, decision: 'reject', note: 'تبقى' })).toBe(null);
  });
  it('الإدارة تكتب سبب التجاوز', () => {
    expect(decisionError({ ...base, decision: 'approve', admin: true, reason: 'قصير' })).toBe('admin_reason');
    expect(decisionError({ ...base, decision: 'approve', admin: true, reason: 'سبب كافٍ للتجاوز' })).toBe(null);
  });
  it('لا قرار بلا طلب معلّق، ولا فتح إن تغيّرت الحال بعد الطلب', () => {
    expect(decisionError({ ...base, pending: null, decision: 'approve' })).toBe('none');
    expect(decisionError({ ...base, decision: 'x' })).toBe('decision');
    expect(decisionError({ ...base, docStatus: 'submitted', decision: 'approve' })).toBe('doc_locked');
    expect(decisionError({ ...base, card: { status: 'returned' }, decision: 'approve' })).toBe('not_approved');
  });
});

describe('ما يُعرض', () => {
  it('بلا النسخة المحفوظة ولا من قرر', () => {
    const v = reopenView({ id: 'r', status: 'approved', reason: 'س', created_at: 't', snapshot: { answers: {} }, decided_by: 'x@y.sa' });
    expect(v.snapshot).toBeUndefined();
    expect(v.decided_by).toBeUndefined();
  });
  it('الحالة للمشارك', () => {
    expect(reopenState({ card: approved, docStatus: 'draft', last: null }).can_request).toBe(true);
    expect(reopenState({ card: approved, docStatus: 'draft', last: { status: 'pending' } }).reason).toBe('pending');
  });
});

describe('البند في «ينتظرني» والنظرة والسجل', () => {
  it('بند قرار يفتح ملف المشارك', () => {
    const it0 = queueItemsFor({ cardReopen: { created_at: '2026-12-01T00:00:00Z' } })[0];
    expect(it0).toMatchObject({ type: 'card', key: 'card_reopen', gate: true });
    expect(waitingAction(it0).kind).toBe('file');
  });
  it('نوع في نظرة المشرف العام وتسميات في الخط الزمني', () => {
    expect(OVERVIEW_KINDS.card_reopen.label).toBeTruthy();
    for (const a of ['card.reopen-request', 'card.reopen-cancel', 'card.reopen-approve', 'card.reopen-reject']) expect(AUDIT_AR[a]).toBeTruthy();
  });
});

describe('الإغلاق على الإعادة المباشرة', () => {
  const src = () => readFileSync(join(__dirname, '../../supabase/functions/leaders-api/admin.ts'), 'utf8');
  it('reviewSubmissionBy يرد إعادة البطاقة المعتمدة ما لم يمر بإذن reopen في الخادم', () => {
    expect(src()).toMatch(/!opts\.reopen && \(cur as any\)\.status === 'reviewed' && isGateModel/);
    expect(src()).toMatch(/card_reopen_required/);
  });
  it('الإذن لا يأتي من جسم الطلب', () => {
    expect(src()).not.toMatch(/b\.reopen/);
  });
});
