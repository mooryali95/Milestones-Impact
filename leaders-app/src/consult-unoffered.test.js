// المرحلة ج1: طلب الاستشارة «المفتوح» بلا عرض لا يبقى عالقًا. القواعد الخالصة هنا (متى يُعدّ منقطعًا، ومن قُصد به، وبند
// الصندوق)، والمسارات على قاعدة في الذاكرة في expert_unoffered_test.ts (Deno)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { intendedExpert, OFFER_INTENT_ACTIONS, OFFER_TRAIL_ACTIONS, OPEN_REOFFER_MINUTES, OPEN_UNOFFERED_HOURS, openStuck } from '../../supabase/functions/leaders-api/logic.js';
import { INBOX_KINDS, inboxOf, unofferedBefore } from '../../supabase/functions/leaders-api/inbox.js';
import { PARTICIPANT_REQUEST_HINT } from '../../supabase/functions/leaders-api/labels.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const NOW = Date.parse('2026-11-30T12:00:00Z');
const ago = (min) => new Date(NOW - min * 6e4).toISOString();
const log = (action, expert_id, min) => ({ action: `expert-request.${action}`, after: expert_id ? { expert_id } : {}, created_at: ago(min) });

describe('الطلب المفتوح بلا عرض: متى يُكمَل عرضه', () => {
  it('المفتوح وحده، وبعد مهلة الدقائق من آخر تغيير له، وما لا تاريخ له يُعدّ قديمًا', () => {
    expect(openStuck({ status: 'open', updated_at: ago(OPEN_REOFFER_MINUTES) }, NOW)).toBe(true);
    expect(openStuck({ status: 'open', updated_at: ago(OPEN_REOFFER_MINUTES - 1) }, NOW)).toBe(false);
    expect(openStuck({ status: 'open', created_at: ago(1) }, NOW)).toBe(false);
    expect(openStuck({ status: 'open' }, NOW)).toBe(true);
    for (const status of ['offered', 'accepted', 'unmatched', 'cancelled', 'completed']) expect(openStuck({ status, updated_at: ago(9999) }, NOW)).toBe(false);
    expect(openStuck(null, NOW)).toBe(false);
  });
  it('المهلتان مرتبتان: الإكمال الآلي دقائق، وظهوره للإدارة بعد أن يمر عليه مرور الساعة', () => {
    expect(OPEN_REOFFER_MINUTES).toBeGreaterThanOrEqual(5);
    expect(OPEN_UNOFFERED_HOURS * 60).toBeGreaterThan(60 + OPEN_REOFFER_MINUTES);
    expect(unofferedBefore(NOW)).toBe(ago(OPEN_UNOFFERED_HOURS * 60));
  });
});

describe('من قُصد بالعرض المنقطع: من سجل الطلب، بلا عمود جديد', () => {
  it('آخر أثر اختيار لم يتبعه عرض: اختيار المشارك وإسناد الإدارة من الترشيح، وتغيير الخبير يُحترم ولو خارجه', () => {
    expect(intendedExpert([log('chosen', 'e1', 20)])).toEqual({ id: 'e1', manual: false });
    expect(intendedExpert([log('create', 'e2', 20)])).toEqual({ id: 'e2', manual: false });
    expect(intendedExpert([log('chosen', 'e1', 900), log('offered', 'e1', 899), log('expired', 'e1', 60), log('reassign', 'e3', 20)], ['e1'])).toEqual({ id: 'e3', manual: true });
    // الترتيب بوقت الأثر لا بترتيب وصوله
    expect(intendedExpert([log('reassign', 'e3', 20), log('chosen', 'e1', 900)])).toEqual({ id: 'e3', manual: true });
  });
  it('ما تبعه عرض أو اعتذار أو انقضاء أو «لا خبير مطابق» أو دورة جديدة يعود إلى الترتيب العام', () => {
    for (const after of ['offered', 'declined', 'expired', 'unmatched', 'retry']) expect(intendedExpert([log('chosen', 'e1', 30), log(after, 'e1', 20)])).toBeNull();
    expect(intendedExpert([log('queued', null, 20)])).toBeNull();
    expect(intendedExpert([log('create', null, 20)])).toBeNull();
    expect(intendedExpert([])).toBeNull();
    expect(intendedExpert(null)).toBeNull();
  });
  it('من عُرض عليه وانتهى (tried) لا يُقصد من جديد، وأثر التعذّر نفسه لا يحجب الاختيار', () => {
    expect(intendedExpert([log('chosen', 'e1', 20)], ['e1'])).toBeNull();
    expect(intendedExpert([log('chosen', 'e1', 30), log('offer-failed', null, 20)])).toEqual({ id: 'e1', manual: false });
    expect(OFFER_TRAIL_ACTIONS).toEqual(expect.arrayContaining(OFFER_INTENT_ACTIONS));
    expect(OFFER_TRAIL_ACTIONS).not.toContain('expert-request.offer-failed');
  });
});

describe('«ينتظرني»: طلب خبير لم يُعرض على أحد', () => {
  it('بند بنوعه يقود إلى طلبات الإسناد بعرض «يحتاج تدخلًا»، ويتأخر متى مضى عليه يوم', () => {
    const r = inboxOf({ expert_unoffered: [
      { id: 'r1', participant_id: 'p1', title: 'سارة', sub: 'موجّه', at: ago(OPEN_UNOFFERED_HOURS * 60 + 5) },
      { id: 'r2', participant_id: 'p2', title: 'خالد', sub: 'مرشد', at: ago(26 * 60) },
    ] }, NOW);
    expect(r.counts.expert_unoffered).toBe(2);
    expect(r.by_tab.experts).toEqual({ n: 2, late: 1 });
    const [old, fresh] = r.items;
    expect([old.id, old.late, fresh.id, fresh.late]).toEqual(['r2', true, 'r1', false]);
    expect(fresh.to).toEqual({ tab: 'experts', id: null, query: 'view=attention' });
    expect(fresh.kind_ar).toBe(INBOX_KINDS.expert_unoffered.label);
    expect(INBOX_KINDS.expert_unoffered.label).not.toMatch(/[-–—]/);
  });
  it('الخادم يقرأه بالحد نفسه، ومصدره المفتوح وحده بعمر توقفه', () => {
    const admin = read('supabase/functions/leaders-api/admin.ts');
    expect(admin).toMatch(/expert_unoffered: db\.from\('expert_requests'\)[^\n]*\.eq\('status', 'open'\)\.lt\('updated_at', unofferedBefore\(\)\)/);
    expect(admin).toMatch(/expert_unoffered: rows\.expert_unoffered\.map\([^\n]*at: r\.updated_at/);
  });
});

describe('الخادم: مواضع الانقطاع كلها تمر بالإكمال', () => {
  const src = read('supabase/functions/leaders-api/experts.ts');
  const fn = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from) + from.length));
  it('مرور الساعة يقرأ المفتوح الأقدم من مهلته ويكمله بـofferNext نفسه، ولا يمس عمره قبل المحاولة', () => {
    const sweep = fn('export async function sweepOffers', '\n}\n');
    expect(sweep).toMatch(/\.eq\('status', 'open'\)\s*\.lt\('updated_at', new Date\(Date\.now\(\) - OPEN_REOFFER_MINUTES \* 6e4\)/);
    expect(sweep).toMatch(/await resumeOffer\(r\)\.catch\(\(e\) => offerFailed\(r, e, 'sweep'\)\)/);
    expect(sweep).toMatch(/offerNext\(\{ \.\.\.r, tried \}, undefined, 'offer_expired'\)\.catch/);
    expect(fn('async function resumeOffer', '\n}\n')).toContain('return offerNext(r, pick || await intendedPick(r));');
  });
  it('اعتذار الخبير وطلب المشارك لا يعودان خطأً بعد أن حُفظ أثرهما', () => {
    expect(src).toMatch(/offerNext\(\{ \.\.\.r, tried \}, undefined, 'declined'\)\.catch\(\(e\) => offerFailed\(r, e, 'decline'\)\)/);
    const choose = fn('export async function myChoose', '\n}\n');
    expect(choose).toContain("if (error?.code === '23505') return chooseAgain(p, role, pick, note);");
    expect(choose).toMatch(/catch \(e\) \{\s*await offerFailed\(data, e, 'participant'\);\s*return \{ success: true, status: 'open', expert: null \};/);
  });
  it('طلب المشارك من جديد: المعروض والمقبول على الرفض نفسه، والمفتوح يُكمَل أو يُقال إنه لدى الفريق', () => {
    const again = fn('async function chooseAgain', '\n}\n');
    expect(again).toMatch(/if \(live\?\.status !== 'open'\) throw new Fail\(`لديك طلب \$\{roleAr\(role\)\} قائم`, 409\);/);
    expect(again).toContain("if (!openStuck(live)) return { success: true, status: 'open', expert: null };");
    expect(again).toContain('await resumeOffer(live, again)');
    // ما يراه المشارك للمفتوح محايد صادق كما كان (قرار المالك 2026-11-30): لدى فريق البرنامج
    expect(PARTICIPANT_REQUEST_HINT.open).toContain('يتولى فريق البرنامج إسناده');
    // والشاشة تقول الشيء نفسه لرد بلا خبير، فلا نص جديد
    expect(read('leaders-app/src/screens/ChooseExpert.jsx')).toMatch(/r\.success && !r\.expert\) \{ setMsg\(\{ ok: 'وصل طلبك إلى فريق البرنامج/);
  });
});
