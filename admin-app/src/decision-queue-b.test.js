// طابور القرار، المرحلة ب (اعتمده المالك 2026-12-04): بريد الإدارة عن المبادرة أحداث في جدول التوجيه نفسه، والمعلّقة بعد
// انتهاء الدفعة سطر في الملخص اليومي، وافتراضيات الإدارة ومفتاح التوجيه في مجموعة decision_queue (مطفأ افتراضيًا)،
// ونصوص تفضيل الخبير عربية بلا شرطات، والواجهتان تقرآن من المصدر نفسه لا من نسخة ثانية
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { digestEvents, EVENT_INDEX, route, screenOf, wanted } from '../../supabase/functions/_shared/notify-routing.js';
import { cleanGroup, DEFAULTS, SETTINGS } from '../../supabase/functions/leaders-api/settings.js';
import { DQ_DEFAULTS, DQ_MODE_HINT_AR, DQ_MODES, DQ_UI, dqModeHints, dqWhenAr } from '../../supabase/functions/leaders-api/decision-queue.js';
import { liveWhen, MAIL_TYPE_INDEX } from '../../supabase/functions/leaders-api/mail-catalog.js';

const ROOT = join(__dirname, '../..');
const src = (p) => readFileSync(join(ROOT, p), 'utf8');
const TEAM = ['capstone_team_review', 'card_team_review', 'capstone_update_team_review'];

describe('بريد الإدارة عن المبادرة في جدول التوجيه', () => {
  it('ما ينتظر الفريق بلا مستشار طابور عمل: Slack فورًا ويدخل الملخص، والبريد احتياطه', () => {
    for (const k of TEAM) {
      expect(EVENT_INDEX[k]).toMatchObject({ category: 'ops', tier: 'important', digest: true, locked: false });
      expect(wanted(k)).toEqual({ email: false, slack: true, digest: true });
      expect(route(k, undefined, 'unconfigured').email).toBe(true);
      expect(screenOf(k)).toBe('#/leaders/capstones');
    }
  });
  it('المعلّقة بعد انتهاء الدفعة سطر في الملخص اليومي بلا بريد ولا Slack («متوازن»)، والمالك يغيّره من صفه', () => {
    expect(wanted('capstone_end_pending')).toEqual({ email: false, slack: false, digest: true });
    expect(digestEvents()).toContain('capstone_end_pending');
    expect(wanted('capstone_end_pending', { preset: 'balanced', rows: { capstone_end_pending: { email: true, slack: false, digest: false } } }).email).toBe(true);
  });
  it('الدوال تمر بالجدول بأسماء الأحداث نفسها، والبريد المباشر باقٍ حين يُطفأ المفتاح', () => {
    const cap = src('supabase/functions/leaders-api/capstone.ts');
    const md = src('supabase/functions/leaders-api/model-digest.ts');
    const dq = src('supabase/functions/leaders-api/decision-queue.ts');
    for (const k of ['capstone_team_review', 'capstone_update_team_review', 'capstone_end_pending']) expect(cap).toContain(`initiativeTeamMail('${k}'`);
    expect(md).toContain("initiativeTeamMail('card_team_review'");
    expect(dq).toMatch(/admin_route !== true\) \{\s*await sendMail\(CONFIG\.alertEmail/);
  });
});

describe('افتراضيات الإدارة (decision_queue)', () => {
  it('مطفأ للجميع افتراضيًا، والتوجيه مطفأ، ويحررها المالك من مركز البريد', () => {
    expect(DEFAULTS.decision_queue).toMatchObject({ enabled: false, experts: [], admin_route: false, window_hours: 3, card_window_hours: 1, daily_cap: 3, quiet_from: 22, quiet_to: 7 });
    expect(DQ_DEFAULTS.admin_route).toBe(false);
    expect(SETTINGS.decision_queue).toMatchObject({ owner: true, panel: 'mailcenter' });
    expect(cleanGroup('decision_queue', { admin_route: true }).value.admin_route).toBe(true);
    expect(cleanGroup('decision_queue', { admin_route: 'yes' }).ok).toBe(false);
  });
  it('قسمها في «التوجيه» يرسم من تعريف المجموعة نفسه ويحفظ بالإجراء نفسه', () => {
    const ui = src('admin-app/src/screens/DecisionQueueDefaults.jsx');
    expect(ui).toContain("cleanGroup('decision_queue'");
    expect(ui).toContain("L('admin.settings-save', { group: 'decision_queue'");
    expect(src('admin-app/src/screens/NotifyRouting.jsx')).toContain('<DecisionQueueDefaults');
  });
});

describe('تفضيل الخبير في لوحته', () => {
  it('لكل طريقة وصول شرحها، ولا «مطفأ» لما ينتظر القرار', () => {
    expect(Object.keys(DQ_MODE_HINT_AR).sort()).toEqual([...DQ_MODES].sort());
    expect(DQ_MODES).not.toContain('off');
  });
  it('النصوص عربية بلا شرطات', () => {
    for (const t of [...Object.values(DQ_UI), ...Object.values(DQ_MODE_HINT_AR)]) expect(t).not.toMatch(/[–—]| - /);
  });
  it('الوصف من قيم الإعداد الحية لا من رقم مكتوب: ما تحرره الإدارة يظهر للخبير وفي «رحلة البريد»', () => {
    expect(DQ_MODE_HINT_AR.grouped).toContain('كل ثلاث ساعات على الأكثر');
    const s = { window_hours: 5, card_window_hours: 2, daily_cap: 2, quiet_from: 0, quiet_to: 0 };
    expect(dqModeHints(s).grouped).toContain('كل خمس ساعات على الأكثر');
    expect(dqModeHints({ window_hours: 2, card_window_hours: 2 }).grouped).not.toContain('أسرع');
    expect(dqWhenAr(null)).toContain('كل ثلاث ساعات على الأكثر، وساعة إن انتظرت بطاقة، وثلاث مرات في اليوم، ولا شيء في ساعات الهدوء');
    expect(dqWhenAr(s)).toBe('بعدد ما ينتظره في «ينتظرك»: كل خمس ساعات على الأكثر، وكل ساعتين إن انتظرت بطاقة، ومرتين في اليوم.');
    expect(dqWhenAr({ window_hours: 11, daily_cap: 1 })).toContain('كل 11 ساعة على الأكثر');
    expect(liveWhen(MAIL_TYPE_INDEX['decision-queue'], { dq: s })).toBe(dqWhenAr(s));
    // نسخة الإدارة من المعلّقة بعد انتهاء الدفعة بحال admin_route: مطفأ افتراضيًا فبريد مباشر، ومفعّلًا بقناة «التوجيه»
    const end = MAIL_TYPE_INDEX['capstone-end-pending'];
    expect(liveWhen(end, {})).toContain('بريد مباشر إلى بريد التنبيه');
    expect(liveWhen(end, { dq: { admin_route: true } })).toContain('كما يقرر «قواعد التنبيهات»: الملخص اليومي');
    for (const t of [dqWhenAr(s), liveWhen(end, {}), ...Object.values(dqModeHints(s))]) expect(t).not.toMatch(/[–—]| - /);
  });
  it('القسم للخبير المفعّل له وحده، ويحفظ بإجراء تفضيلاته نفسه', () => {
    const mc = src('leaders-app/src/screens/MessageCenter.jsx');
    expect(mc).toContain('d.delivery?.active && <Delivery');
    expect(mc).toContain('call(actions.prefs, { delivery: patch })');
  });
});
