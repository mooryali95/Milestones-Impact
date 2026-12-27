// ما تقوله «قواعد التنبيهات» من بياناتها: الجملة، والتعديلات، والرسم، وساعات الهدوء (notify-rules.js)
import { describe, expect, it } from 'vitest';
import {
  alertSplit, alertsSay, alertsSub, channelsAr, draftValue, editsLine, flowCap, flowOf, flowText, heldAr, pendingAr, previewState, queueSay, quietDay, ruleEdits, ruleGroups, ruleTab, stable, writtenAr,
} from './notify-rules.js';
import { CHANNELS, EVENTS, impactOf } from '../../supabase/functions/_shared/notify-routing.js';
import { ALERTS } from '../../supabase/functions/leaders-api/participant-alerts.js';

const base = { preset: 'balanced', rows: {}, digest_hour: 9 };
const withRow = (row, over = {}) => ({ ...base, rows: { payment_new: row }, ...over });

describe('روابط التبويبات', () => {
  it('القديم وما لا يُعرف يفتحان «الإدارة»', () => {
    expect(ruleTab('routing')).toBe('routing');
    expect(ruleTab(undefined)).toBe('routing');
    expect(ruleTab('routing-people')).toBe('routing-people');
    expect(ruleTab('routing-experts')).toBe('routing-experts');
  });
});

describe('تعديلات الإدارة', () => {
  it('بلا تغيير لا تعديل، وصف يساوي الإعداد الجاهز ليس تعديلًا', () => {
    expect(ruleEdits(base, base)).toEqual([]);
    expect(ruleEdits(base, draftValue(withRow({ email: false, slack: true, digest: true })))).toEqual([]);
  });
  it('الإضافة والرفع والصمت بجملها', () => {
    const one = (row) => ruleEdits(base, draftValue(withRow(row)))[0];
    expect(one({ email: true, slack: true, digest: true })).toMatch(/^يُضاف البريد إلى «/);
    expect(one({ email: false, slack: true, digest: false })).toMatch(/^يُرفع الملخص اليومي عن «/);
    expect(one({ email: false, slack: false, digest: false })).toMatch(/» في السجل وحده$/);
    expect(one({ email: true, slack: false, digest: false })).toMatch(/» في البريد بدل Slack والملخص اليومي$/);
  });
  it('تبديل الإعداد الجاهز تعديل واحد وإن حرّك عشرات الأحداث، والساعة تعديل', () => {
    expect(ruleEdits(base, { ...base, preset: 'all' })).toEqual(['الإعداد «كل شيء» بدل «متوازن»']);
    const two = ruleEdits(base, { ...base, preset: 'all', digest_hour: 7 });
    expect(two[1]).toBe('الملخص اليومي 07:00 بدل 09:00');
    expect(editsLine(two)).toBe('الإعداد «كل شيء» بدل «متوازن»، ومعه تعديل آخر');
    expect(pendingAr(two.length)).toBe('تعديلان ينتظران الحفظ');
  });
  it('الأقسام تجمع كل الأحداث مرة واحدة، ومجموع القناة عدد صفوفها', () => {
    const g = ruleGroups(base, base);
    expect(g.reduce((n, x) => n + x.rows.length, 0)).toBe(EVENTS.length);
    for (const x of g) for (const c of CHANNELS) expect(x.sum[c]).toBe(x.rows.filter((e) => e.want[c]).length);
    const edited = ruleGroups(base, draftValue(withRow({ email: true, slack: true, digest: true }))).flatMap((x) => x.rows).filter((e) => e.edited);
    expect(edited.map((e) => e.key)).toEqual(['payment_new']);
    expect(channelsAr(edited[0].was)).toBe('Slack والملخص اليومي');
  });
});

describe('رسم الإدارة', () => {
  const counts = { payment_new: 6, cert_key_missing: 1 };
  it('الأعداد من impactOf نفسها، والمتقطع لما يضيفه التعديل وحده', () => {
    const draft = draftValue(withRow({ email: true, slack: true, digest: true }));
    const f = flowOf({ counts, saved: base, draft, days: 7 });
    expect(f.now).toEqual(impactOf(counts, draft, 'ok', 7));
    expect(f.was).toEqual(impactOf(counts, base, 'ok', 7));
    expect(f.now.email - f.was.email).toBe(6);
    expect(f.total).toBe(7);
    expect(f.lines.filter((l) => l.mark)).toMatchObject([{ tier: 'important', channel: 'email', mark: 'new' }]);
    expect(flowText(f)).toContain('البريد 7 بدل 1');
  });
  it('قناة تُرفع عن الدرجة كلها خط يزول', () => {
    const f = flowOf({ counts, saved: base, draft: { ...base, preset: 'quiet' }, days: 7 });
    expect(f.lines.filter((l) => l.mark === 'gone').map((l) => `${l.tier}-${l.channel}`)).toContain('info-digest');
  });
  it('رفع قناة عن حدث واحد والباقي عليها خط منقوص لا يغيب، والعدد ينقص معه', () => {
    const two = { ...base, rows: { payment_new: { email: true, slack: true, digest: true }, sponsor_request: { email: true, slack: true, digest: true } } };
    const f = flowOf({ counts, saved: two, draft: { ...two, rows: { sponsor_request: two.rows.sponsor_request } }, days: 7 });
    expect(f.lines.filter((l) => l.mark)).toMatchObject([{ tier: 'important', channel: 'email', mark: 'less', solid: true }]);
  });
  it('بصمة القيم لا تتأثر بترتيب المفاتيح، وتتغير بالقيمة', () => {
    expect(stable({ a: 1, r: { x: 1, y: [2, 1] } })).toBe(stable({ r: { y: [2, 1], x: 1 }, a: 1 }));
    expect(stable({ a: 1 })).not.toBe(stable({ a: 2 }));
  });
  it('أعداد لم تصل لا تصير أصفارًا، والصفر يُقال', () => {
    const none = flowOf({ counts: undefined, saved: base, draft: base });
    expect([none.now, none.total]).toEqual([null, null]);
    expect(flowCap({}, none, 'ok')).toBe('لم تصل أعداد الأحداث، فلا يُقدَّر ما يصلك');
    expect(flowText(none)).not.toMatch(/NaN|undefined|null/);
    const failed = flowOf({ counts: {}, partial: true, saved: base, draft: base, days: 7 });
    expect([failed.now, failed.total]).toEqual([null, null]);
    expect(flowOf({ counts, partial: true, saved: base, draft: base }).total).toBe(7);
    const zero = flowOf({ counts: {}, saved: base, draft: base, days: 7 });
    expect(zero.now).toEqual({ email: 0, slack: 0, digest: 0 });
    expect(flowCap({ days: 7, alert_mail_week: 0 }, zero, 'ok')).toBe('لا أحداث في آخر 7 أيام');
  });
  it('ما وصل فعلًا بصيغة عدده، وSlack غير المضبوط يُذكر', () => {
    const f = flowOf({ counts, saved: base, draft: base, days: 7 });
    expect(flowCap({ days: 7, alert_mail_week: 9 }, f, 'ok')).toBe('تقدير لآخر 7 أيام، ووصلت فعلًا 9 رسائل');
    expect(flowCap({ days: 7 }, f, 'ok')).toBe('تقدير لآخر 7 أيام');
    expect(flowCap({ days: 7, alert_mail_week: 0 }, f, 'unconfigured')).toMatch(/ولم تصل فعلًا أي رسالة\. Slack غير مضبوط/);
    expect(previewState({ slack: { configured: false }, alerts: { webhook: false } })).toBe('unconfigured');
    expect(previewState({ slack: { configured: false }, alerts: { webhook: true } })).toBe('ok');
    expect(previewState(null)).toBe('ok');
  });
});

describe('تنبيهات المشارك', () => {
  it('كل تنبيه علامة واحدة، والتعديل يُعد', () => {
    const s = alertSplit({}, { 'stage-move': 'email', 'track-change': 'off' });
    expect(s.ticks).toHaveLength(ALERTS.length);
    expect(s.email + s.platform + s.off).toBe(ALERTS.length);
    expect(s.email).toBe(s.was + 1);
    expect(s.edits).toBe(s.ticks.filter((t) => t.edited).length);
    expect(alertSplit({}, {}).edits).toBe(0);
  });
  it('الجملة بصيغة عددها', () => {
    const say = (email) => alertsSay({ email, ticks: Array(18) });
    expect([0, 1, 2, 7].map(say)).toEqual(['لا تنبيه يصل بالبريد', 'واحد من 18 تنبيهًا يصل بالبريد', 'اثنان من 18 تنبيهًا يصلان بالبريد', '7 من 18 تنبيهًا تصل بالبريد']);
    expect(alertsSub({ platform: 10, off: 1 })).toBe('10 في المنصة وحدها، وواحد موقوف');
    expect([writtenAr(0), writtenAr(2), writtenAr(9)]).toEqual(['', 'كُتب مرتين بلا بريد', 'كُتب 9 مرات بلا بريد']);
  });
});

describe('الخبراء', () => {
  it('الهدوء على 24 ساعة عبر منتصف الليل، وما يتغير يُعلَّم، وتساوي الطرفين لا هدوء', () => {
    const v = { quiet_from: 22, quiet_to: 7 };
    const d = quietDay(v, { quiet_from: 20, quiet_to: 7 });
    expect(d).toHaveLength(24);
    expect(d.filter((x) => x.quiet).map((x) => x.h)).toEqual([0, 1, 2, 3, 4, 5, 6, 20, 21, 22, 23]);
    expect(d.filter((x) => x.edited).map((x) => x.h)).toEqual([20, 21]);
    expect(quietDay(v, { quiet_from: 5, quiet_to: 5 }).some((x) => x.quiet)).toBe(false);
    expect(quietDay(v, {})).toBeNull();
  });
  it('الحال والمنتظر بصيغة العدد', () => {
    expect(queueSay({ enabled: true, experts: [] })).toBe('البريد المجمّع يعمل لكل الخبراء');
    expect(queueSay({ enabled: false, experts: [] })).toBe('البريد المجمّع مطفأ للجميع');
    expect([1, 2, 3].map((n) => queueSay({ enabled: false, experts: Array(n) }))).toEqual(['تجربة البريد المجمّع تعمل لخبير واحد', 'تجربة البريد المجمّع تعمل لخبيرين', 'تجربة البريد المجمّع تعمل لـ3 خبراء']);
    expect([0, 1, 2, 6].map(heldAr)).toEqual(['لا شيء ينتظر الإرسال الآن', 'عنصر واحد ينتظر الرسالة القادمة', 'عنصران ينتظران الرسالة القادمة', '6 عناصر تنتظر الرسالة القادمة']);
  });
});
