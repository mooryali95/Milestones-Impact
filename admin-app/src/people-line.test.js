import { describe, expect, it } from 'vitest';
import { INITIATIVE_STAGE_KEYS } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { ONBOARDING_AR, ONBOARDING_STEPS } from '../../supabase/functions/leaders-api/onboarding.js';
import { actOf, nowOf, stationOf, STATIONS } from './people-line.js';

const NOW = Date.parse('2026-12-23T09:00:00Z');
const ago = (n) => new Date(NOW - n * 864e5).toISOString();
const ob = (step, x = {}) => ({ step, label: ONBOARDING_AR[step], remaining: '', answered: 0, total: 0, ...x });
const at = (step, x = {}) => ({ status: 'assessing', onboarding: ob(step), last_active_at: ago(1), ...x });
const live = (stage, waiting, x = {}) => ({ status: 'enrolled', onboarding: ob('done'), initiative_stage: stage, waiting, last_active_at: ago(1), ...x });

describe('سطر المشارك: خط الرحلة', () => {
  it('كل خطوة وكل مرحلة لها محطة، والترتيب لا يرجع إلى الوراء قبل الاعتماد', () => {
    expect(['profile', 'assessment_todo', 'assessment_doing', 'approval'].map((s) => stationOf(at(s)).now)).toEqual([0, 1, 1, 2]);
    expect(INITIATIVE_STAGE_KEYS.map((k) => stationOf(live(k)).now)).toEqual([3, 3, 4, 5, 4, 5, 5, null]);
    expect(stationOf(live('approved')).done).toBe(STATIONS.length);
    expect(ONBOARDING_STEPS).toHaveLength(5);   // خطوة جديدة تحتاج محطة هنا
  });
  it('من خرج، أو تعذرت قراءة مرحلة مبادرته: ما تم وحده، بلا «الآن»', () => {
    expect(stationOf(live('chapters', null, { status: 'withdrawn' }))).toEqual({ done: 4, now: null, unknown: false });
    expect(stationOf(live(null))).toEqual({ done: 3, now: null, unknown: true });
  });
  it('من سلّم قياسه ولم يُعتمد لا يُعدّ معتمدًا', () => {
    const p = live('not_started', { who: null, verdict: { state: 'stuck', text: '' } }, { status: 'assessing' });
    expect(stationOf(p)).toEqual({ done: 2, now: 2, unknown: false });
    expect(stationOf({ ...p, status: 'suspended' })).toEqual({ done: 2, now: null, unknown: false });
    expect(nowOf(p, NOW)).toMatchObject({ text: null });
    expect(actOf(p, NOW)).toBeNull();
    expect(stationOf({ ...p, placements: [{ approved_at: ago(3) }] }).done).toBe(3);
  });
});

describe('سطر المشارك: ما حاله الآن وما المطلوب', () => {
  it('قبل الاعتماد: أين توقف بعدد إجاباته، والأحمر بعد عشرة أيام بلا نشاط', () => {
    const p = at('assessment_doing', { onboarding: ob('assessment_doing', { answered: 12, total: 40, remaining: 'أجاب 12 من 40' }) });
    expect(nowOf(p, NOW)).toMatchObject({ text: 'القياس جارٍ، 12 من 40', late: false });
    expect(actOf(p, NOW)).toBeNull();
    // التوقف حكم الخادم وحده: غياب طويل بلا حكمه لا يُلوّن، فلا يختلف الأحمر عن عدد «متوقفون»
    expect(nowOf({ ...p, last_active_at: ago(20) }, NOW).late).toBe(false);
    const idle = { ...p, last_active_at: ago(20), waiting: { who: 'participant', text: '', verdict: { state: 'stuck', text: 'متوقف عند المشارك: القياس' }, quiet_days: 20 } };
    expect(nowOf(idle, NOW)).toMatchObject({ sub: 'لا نشاط منذ 20 يومًا', late: true, full: 'متوقف عند المشارك: القياس' });
    expect(actOf(idle, NOW)).toBe('nudge');
  });
  it('ما عند الإدارة «راجع»، والعالق والمتأخر «ذكّر»، ومن على المسار بلا فعل', () => {
    const w = (who, state, text = 'المشارك: بند أُعيد له') => ({ who, text, verdict: { state, text: `حكم ${state}` } });
    expect(actOf(at('approval'), NOW)).toBe('review');
    expect(actOf(live('submitted', w('admin', 'admin', 'مراجعتك: بند واحد')), NOW)).toBe('review');
    expect(actOf(live('card', w('participant', 'late')), NOW)).toBe('nudge');
    expect(nowOf(live('card', w('participant', 'late')), NOW)).toMatchObject({ sub: 'حكم late', late: false, due: true });
    expect(actOf(live('card', w('participant', 'on_track')), NOW)).toBeNull();
    expect(nowOf(live('card', w('participant', 'on_track')), NOW)).toMatchObject({ sub: 'بند أُعيد له', late: false });
  });
  it('من أتم مبادرته ولا عمل معلق عليه: لا أحمر ولا تذكير وإن انقطع', () => {
    const p = live('approved', { who: null, text: '', verdict: { state: 'on_track', text: 'على المسار' } }, { last_active_at: ago(20) });
    expect(nowOf(p, NOW)).toMatchObject({ sub: '', late: false });
    expect(actOf(p, NOW)).toBeNull();
    expect(actOf({ ...p, initiative_stage: 'chapters', waiting: { who: null, verdict: { state: 'stuck', text: '' } } }, NOW)).toBe('nudge');
  });
  it('المنسحب: حالته وحدها بلا تذكير، ويبقى ما ينتظر الإدارة ظاهرًا', () => {
    const out = live('card', { who: null, verdict: { state: 'none', text: '' } }, { status: 'withdrawn', last_active_at: ago(60) });
    expect(nowOf(out, NOW)).toMatchObject({ text: null, late: false });
    expect(actOf(out, NOW)).toBeNull();
    expect(actOf({ ...out, waiting: { who: 'admin', text: 'مراجعتك: بند واحد' } }, NOW)).toBe('review');
  });
});
