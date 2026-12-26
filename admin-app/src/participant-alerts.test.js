// تنبيهات المشارك: المصدر الواحد للقناة وما يُسمح به، وتحقق الحفظ، ومعاينة الأثر، وصدق «رحلة البريد»
import { describe, expect, it } from 'vitest';
import { addedMail, ALERT_GROUP_AR, ALERTS, alertChannel, alertRowError, compactAlerts, FIXED_TOPICS } from '../../supabase/functions/leaders-api/participant-alerts.js';
import { cleanGroup, DEFAULTS, resolveSettings, SETTINGS } from '../../supabase/functions/leaders-api/settings.js';
import { MAIL_TYPE_INDEX, mailTypeOf, switchOf } from '../../supabase/functions/leaders-api/mail-catalog.js';
import { SERVICE_MAIL } from './screens/ParticipantAlerts.jsx';

const policy = (rows) => (t) => { const c = alertChannel(t, rows); return c === 'email' ? 'send' : c; };

describe('الفهرس', () => {
  it('مفاتيح بلا تكرار، وافتراض كل تنبيه مما يُسمح به، ومجموعته معروفة، ولا يتداخل مع الثابت', () => {
    expect(new Set(ALERTS.map((a) => a.key)).size).toBe(ALERTS.length);
    for (const a of ALERTS) {
      expect(a.allow, a.key).toContain(a.channel);
      expect(ALERT_GROUP_AR[a.group], a.key).toBeTruthy();
      expect(a.key in FIXED_TOPICS, a.key).toBe(false);
    }
  });
  it('ما ينتظر فعلًا من المشارك لا يوقف، والتذكير مقفل على البريد', () => {
    for (const a of ALERTS.filter((x) => x.group === 'action')) expect(a.allow, a.key).not.toContain('off');
    expect(alertRowError('nudge', 'platform')).toMatch('مقفل');
    expect(alertChannel('nudge', { nudge: 'off' })).toBe('email');
  });
  it('الافتراضي عند أول نشر: البريد لما ينتظر فعلًا ولما يكتبه إنسان، والإعلامات العشرة في المنصة وحدها', () => {
    expect(ALERTS.filter((a) => a.channel === 'email').map((a) => a.key)).toEqual(['nudge', 'review-returned', 'model-returned', 'capstone-notes', 'sponsor-declined', 'observation', 'book-answer']);
  });
  it('اسم موروث أو موضوع مجهول: في المنصة وحدها ولا يُحفظ', () => {
    expect(alertChannel('constructor', {})).toBe('platform');
    expect(alertRowError('constructor', 'email')).toMatch('غير معروف');
    expect(compactAlerts({ constructor: 'email', 'stage-move': 'platform', 'track-change': 'off' })).toEqual({ 'track-change': 'off' });
  });
});

describe('الإعدادات', () => {
  it('المجموعة للمدير الأعلى والمالك ولها لوحتها، والتحقق يرفض ما لا يُسمح به', () => {
    expect(SETTINGS.participant_alerts).toMatchObject({ super: true, panel: 'mailcenter' });
    expect(DEFAULTS.participant_alerts).toEqual({ rows: {}, auto_enabled: true, gap_days: 3, never_max: 2, day_max: 2 });
    expect(cleanGroup('participant_alerts', { rows: { 'capstone-notes': 'off' } }).ok).toBe(false);
    expect(cleanGroup('participant_alerts', { rows: [] }).ok).toBe(false);
    expect(cleanGroup('participant_alerts', { never_max: 6 }).ok).toBe(false);
  });
  it('مخزن تالف يعود حقله إلى الافتراضي', () => {
    expect(resolveSettings([{ key: 'participant_alerts', value: { rows: { nudge: 'off' }, gap_days: 'x', never_max: 0 } }]).participant_alerts)
      .toEqual({ rows: {}, auto_enabled: true, gap_days: 3, never_max: 0, day_max: 2 });
  });
});

describe('معاينة الأثر و«رحلة البريد»', () => {
  it('يُعد ما صار بريدًا وحده', () => {
    const counts = { 'stage-move': 4, 'track-change': 7 };
    expect(addedMail(counts, {}, { 'stage-move': 'email' })).toBe(4);
    expect(addedMail(counts, { 'stage-move': 'email' }, { 'stage-move': 'email' })).toBe(0);
    expect(addedMail(null, {}, { 'stage-move': 'email' })).toBe(0);
  });
  it('الحال تتبع المضبوط: تفعيل بريد إعلام يظهر جزئيًا باسمه، وإطفاء بريد ملاحظة يظهر مطفأ', () => {
    const T = MAIL_TYPE_INDEX;
    expect(switchOf(T['platform-only'], { topicPolicy: policy({}) })).toMatchObject({ state: 'off', where: 'routing' });
    expect(switchOf(T['platform-only'], { topicPolicy: policy({ 'stage-move': 'email' }) })).toMatchObject({ state: 'partial', label: expect.stringContaining('انتقاله إلى مرحلة أخرى') });
    expect(switchOf(T.observation, { topicPolicy: policy({ observation: 'platform' }) }).state).toBe('off');
    expect(switchOf(T['work-review'], { topicPolicy: policy({ 'model-returned': 'platform' }) }).state).toBe('partial');
    expect(mailTypeOf({ kind: 'bulk', category: 'journey', topic: 'observation', subject: 'ملاحظة في رحلتك' })).toBe('observation');
  });
  it('رسائل الخدمة المعروضة مقفلة من فهرس البريد نفسه', () => {
    expect(SERVICE_MAIL).toEqual(expect.arrayContaining(['رمز الدخول', 'أمان الحساب', 'الدفع والاسترداد', 'الختام والشهادة']));
  });
});
