// ملف الرحلة الموحد، المرحلة 1: مفردات الحالة الموحدة في جدول المبادرات (عرض وحده)
import { describe, expect, it } from 'vitest';
import { closingLeftAr, domainBadgeAr, primaryStateAr, scoreOfAr, waitingAtAr } from '../../supabase/functions/leaders-api/labels.js';
import { lastDecisionAr } from './screens/Capstones.jsx';

describe('primaryStateAr', () => {
  it('حالة رئيسية واحدة تسمّي مجالها', () => {
    expect(primaryStateAr({ status: 'draft', card_state: 'approved', initiative_stage: 'card' })).toBe('البطاقة معتمدة، والوثيقة لم تبدأ');
    expect(primaryStateAr({ status: 'draft', card_state: 'approved', initiative_stage: 'chapters', completeness: { done: 0 } })).toBe('البطاقة معتمدة، والوثيقة مسودة');
    expect(primaryStateAr({ status: 'draft', card_state: 'approved', completeness: { done: 0 } })).toBe('البطاقة معتمدة، والوثيقة لم تبدأ');
    // القائمة القديمة بلا اكتمال ولا مرحلة: لا يُجزم بأنها لم تبدأ
    expect(primaryStateAr({ status: 'draft', card_state: 'approved', completeness: null })).toBe('البطاقة معتمدة، والوثيقة مسودة');
    expect(primaryStateAr({ status: 'resubmitting' })).toBe('الوثيقة أُعيد تقديمها، بانتظار المراجع');
    expect(primaryStateAr({ status: 'draft', card_state: 'approved', completeness: { done: 2 } })).toBe('البطاقة معتمدة، والوثيقة مسودة');
    expect(primaryStateAr({ status: 'approved' })).toBe('الوثيقة معتمدة');
    expect(primaryStateAr({ status: 'submitted' })).toBe('الوثيقة بانتظار المراجع');
    expect(primaryStateAr({ status: 'returned' })).toBe('الوثيقة معادة للمشارك');
    expect(primaryStateAr({ status: 'accepted' })).toBe('مقيَّمة، بانتظار الاعتماد');
  });
  it('الشارات الثانوية والدرجة والختام', () => {
    expect(domainBadgeAr('mail', 'لم يصل')).toBe('الإشعار: لم يصل');
    expect(domainBadgeAr('tracking', '')).toBe('');
    expect(scoreOfAr(82)).toBe('82 من 100');
    expect(scoreOfAr(null)).toBe('');
    expect(waitingAtAr('المراجع')).toBe('عند المراجع');
    expect(waitingAtAr('')).toBe('');
    expect(closingLeftAr({ closing_left: 2 })).toBe('ينقص بندا الختام');
    expect(closingLeftAr({ closing_left: 0 })).toBe('');
  });
  it('آخر قرار: الاسم والصفة والتاريخ', () => {
    expect(lastDecisionAr({ status: 'returned', decided_by: 'advisor', decider_name: 'سعد', reviewed_at: '2026-11-25' })).toMatch(/^المستشار: سعد · .+/);
    expect(lastDecisionAr({ status: 'submitted' })).toBe('');
  });
});
