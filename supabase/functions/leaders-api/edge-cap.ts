// ════════════════════════════════════════════════════════════════
// T-27: تنبيه سقف جامع الزيارات عند الحافة (ترحيل 20261206150000_site_analytics_edge_cap)
// ════════════════════════════════════════════════════════════════
// حارس page_views يُسقط ما فوق سقف الدقيقة (1000) وسقف يوم الرياض (60000) ويعدّه over_cap في analytics_rejections،
// فيضيع ذلك بصمت إن لم ينظر أحد في تبويب الأمان. تنبيهان مستقلان من المسح الساعي (cron.expert-offers):
// - edge_cap: مجموع over_cap في الساعة الأخيرة > 0، مرة في يوم الرياض (المفتاح edge_cap:YYYY-MM-DD).
// - edge_cap_day: عدّاد يوم الرياض في page_views_edge_budget (dYYYYMMDD) بلغ الحد، بمفتاح منفصل edge_cap_day:YYYY-MM-DD.
// أعداد وحدها، بلا بريد مشارك ولا مسار ولا موقع زائر. تعذّر القراءة لا يرمي من المسح.
// حدّ معروف (كسائر alertOps): raiseAlert يحجز المهلة ويكتب أثرها قبل الإرسال، فإن لم تصل أي قناة بقي مفتاح اليوم مهدّأً
// 24 ساعة وsent() = false، ولا يُعاد من هنا (تجمعه رسالة «تنبيهات لم تصلك» الساعية، core.ts missedAlerts). «مرة في اليوم» إذن «محاولة واحدة في اليوم» لا «تسليم مضمون».
// وتعذّر قراءة page_views_edge_budget يُسجَّل في سجل الدالة (رمزه وحده) ويبقى day_count = null فلا يطلق edge_cap_day.
// خارج النطاق: حد يومي لكل مصدر (الشق الثاني من T-27) باقٍ مفتوحًا.
import { db, raiseAlert } from './core.ts';

export const EDGE_DAY_CAP = 60000;
// صفوف الرفض مجمّعة بالدقيقة: تُقرأ الساعة من رأس دقيقة المسح ناقص 65 دقيقة، فرفضٌ كُتب في دقيقة المسح السابق بعد قراءته
// لا يسقط بين مسحين (يُعدّ مرتين أحيانًا، والتهدئة اليومية تمنع التكرار)
const HOUR_WINDOW_MS = 65 * 6e4;
const riyadh = (t: number) => new Date(t + 3 * 36e5).toISOString().slice(0, 10);
const sent = (r: { cooled: boolean; webhook: boolean; email: boolean; slack?: boolean }) => !r.cooled && (r.webhook || !!r.slack || r.email);

export async function edgeCapAlert(now = Date.now()) {
  const pub = (db as any).schema('public');
  const day = riyadh(now);
  const out: { over_cap_hour: number | null; day_count: number | null; minute_alert: boolean; day_alert: boolean } = { over_cap_hour: null, day_count: null, minute_alert: false, day_alert: false };
  try {
    const { data, error } = await pub.from('analytics_rejections').select('n').eq('reason', 'over_cap').gte('minute', new Date(Math.floor(now / 6e4) * 6e4 - HOUR_WINDOW_MS).toISOString());
    if (!error && Array.isArray(data)) {
      out.over_cap_hour = data.reduce((a: number, x: any) => a + (Number(x?.n) || 0), 0);
      if ((out.over_cap_hour as number) > 0) out.minute_alert = sent(await raiseAlert('edge_cap', { over_cap_last_hour: out.over_cap_hour }, { key: day }));
    }
  } catch (e) { console.error('edge cap minute:', e); }
  try {
    const { data, error } = await pub.from('page_views_edge_budget').select('n').eq('bucket', `d${day.replaceAll('-', '')}`).maybeSingle();
    if (error) console.error('edge cap day read:', error.code || 'error');
    else {
      out.day_count = Number((data as any)?.n) || 0;
      if ((out.day_count as number) >= EDGE_DAY_CAP) out.day_alert = sent(await raiseAlert('edge_cap_day', { day_count: out.day_count, day_cap: EDGE_DAY_CAP }, { key: day }));
    }
  } catch (e) { console.error('edge cap day:', e); }
  return out;
}
