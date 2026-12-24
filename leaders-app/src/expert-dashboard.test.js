// تدقيق الإنتاج، المرحلة أ (2026-11-10): لوحة الخبير في رحلة واحدة، وتسجيل كل رفض 4xx باسم فعله،
// وترويسات صفحة التطبيق ومساراتها.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('لوحة الخبير في رحلة واحدة (6.2)', () => {
  const index = read('supabase/functions/leaders-api/index.ts');
  const dash = index.slice(index.indexOf("'xp.dashboard': async"), index.indexOf("'xp.consent'"));
  it('الملخص يجمع الأقسام الأربعة بالأفعال نفسها التي تُطلب وحدها', () => {
    // كل قسم بمهلته (preload-deadline.js W): الاسم في preload، ثم الفعل نفسه الذي يُطلب وحده
    for (const [key, action, fn] of [['reviews', 'xp.reviews', 'V2.reviews(e)'], ['participants', 'xp.participants', 'FL.participants(e)'], ['peers', 'xp.peer-list', 'PR.expertList(e)'], ['sus', 'xp.sus-state', "SU.state('expert', e)"]]) {
      expect(dash, action).toContain(`W('${key}', '${action}', () => ${fn})`);
      // xp.reviews وحده يأخذ صفحة الطابور وترتيبه (المرحلة 3)، والمجمّع صفحته الأولى بالترتيب الافتراضي
      expect(index, action).toContain(action === 'xp.reviews' ? "'xp.reviews': (e, b) => V2.reviews(e, b)," : action === 'xp.participants' ? "'xp.participants': (e, b) => FL.participants(e, b)," : `'${action}': (e) => ${fn},`);
    }
    // تقييم 360 (feedback360.ts) في الرحلة نفسها
    // 360 المخفي يُجاب بالحارس نفسه الذي يجيب xp.f360 وحده (features.js)
    expect(dash).toContain("W('f360', 'xp.f360', () => FT.gate('xp.f360').then((soft) => soft || FB.advisorList(e)))");
    expect(index).toContain("'xp.f360': (e) => FB.advisorList(e),");
    // وجلسات دفعاته التي يعرض رمز حضورها (W2) بالفعل نفسه الذي يُطلب وحده
    expect(dash).toContain("W('workshops', 'xp.workshops', () => V.expertWorkshops(e))");
    expect(index).toContain("'xp.workshops': (e) => V.expertWorkshops(e),");
    expect(dash).toContain("return { ...d, queue, preload: preloadOf({ reviews, participants: only && b.view === 'inbox' ? DEFERRED : participants, peers, sus, f360, workshops, second, panel_calls: panelCalls, panel_items: panelItems, returned, proofs, bookq }) };");
    expect(dash).toContain("W('returned', 'xp.returned-mine', () => V2.returnedMine(e))");
    // إثبات المستوى (level-proofs.ts) في الرحلة نفسها بالفعل الذي يُطلب وحده
    expect(dash).toContain("W('proofs', 'xp.proofs', () => LP.xpList(e))");
    expect(index).toContain("'xp.proofs': (e) => LP.xpList(e),");
    // وأسئلة المشاركين من مقاطع الكتاب (book-notes.ts)
    expect(dash).toContain("W('bookq', 'xp.book-questions', () => BN.expertList(e))");
    expect(index).toContain("'xp.book-questions': (e) => BN.expertList(e),");
    expect(dash).toContain("W('second', 'xp.second-opinions', () => SO.xpSecondInbox(e))");
    expect(index).toContain("'xp.second-opinions': (e) => SO.xpSecondInbox(e),");
  });
  it('كل عرض يأخذ أقسامه وحدها، وما سواها مُرجأ يطلبه عرضه، وبلا view (واجهة أقدم) الكل', () => {
    expect(index).toMatch(/inbox: \['reviews', 'participants', 'peers', 'sus', 'workshops', 'second', 'panel_calls', 'panel_items', 'returned', 'proofs', 'bookq'\],\n  people: \['participants', 'f360'\],\n  sessions: \['workshops'\],/);
    expect(dash).toContain('(only && !only.includes(name) ? DEFERRED : withDeadline(name, settle(action, run())))');
  });
  it('لا تجميع قبل الموافقة أو الاعتماد، ولا في إعادة التحميل الخفيفة', () => {
    // «تكليفاتي» (فريق الجهة والدفعة، المرحلة 2) تُضاف بعد الموافقة والاعتماد وقبل عودة الخفيفة، والتجميع بعدها كما كان
    // وعضو اللجنة بلا دور في الرحلة لا يُجمع له شيء منها (content_only)
    expect(dash).toContain('if (!d?.success || d.consent_needed || d.onboarding || !journeyApproved(e)) return d;');
    expect(dash).toContain('if (b.lite === true) return d;');
    expect(dash.indexOf('if (b.lite === true) return d;')).toBeLessThan(dash.indexOf('await Promise.all(['));
    expect(dash.indexOf("d.assignments = await settle('xp.assignments'")).toBeGreaterThan(dash.indexOf('d.onboarding) return d;'));
  });
  it('خطأ قسم يبقى له بشكل رد الفعل وحده، ولا يُسقط اللوحة', () => {
    const settle = index.slice(index.indexOf('async function settle'), index.indexOf('const QUIET'));
    expect(settle).toContain('return { success: false, message: e.message, code: e.code, ...e.extra };');
    expect(settle).toContain("code: 'internal', ref");
  });
  it('الواجهة تقرأ المجمّع مرة واحدة وتطلب كل قسم وحده إن غاب', () => {
    const ui = read('leaders-app/src/screens/ExpertPortal.jsx');
    for (const c of ['AdvisorReviews initial={pre.reviews}', 'PeerQueue initial={pre.peers}', 'MyParticipants onOpen={openFile} initial={pre.participants}', 'initial={pre.sus}']) expect(ui, c).toContain(c);
    // rev: عداد المراجعة بعد الحفظ يعيد الجلب، والتحميل الأول من المجمّع بلا طلب ثانٍ
    expect(ui.match(/useEffect\(\(\) => \{ if \(!initial \|\| rev\) load\(\); \}, \[rev\]\);/g)).toHaveLength(3);
    // بعد الخروج إلى ملف: لا تُستعمل حمولة التحميل الأول ثانية، بل ما لا يغيّره الملف وحده (carried)
    expect(ui).toContain("const CARRIED = ['second', 'panel_calls', 'panel_items'];");
    expect(read('leaders-app/src/SusCard.jsx')).toContain('if (initial) return undefined;');
  });
});

describe('كل رفض 4xx مسجّل باسم فعله (6.1)', () => {
  const index = read('supabase/functions/leaders-api/index.ts');
  it('في معالج الأخطاء العام وفي الأقسام المجمّعة، بلا بريد ولا متن', () => {
    // ومعه معرّف بناء الواجهة من ترويسة x-client-build (تصور التحديث بلا أثر، المرحلة 4)
    expect(index).toContain('logRefusal(action, e.status, e.code, build);\n      return reply(req,');
    expect(index).toContain('logRefusal(action, e.status, e.code); return { success: false');
    const log = index.slice(index.indexOf('function logRefusal'), index.indexOf('function logRefusal') + 330);
    expect(log).toContain('console.warn(`leaders-api refused ${action} ${status} ${code || \'-\'} build=${build || \'-\'}`)');
    expect(log).not.toMatch(/email|message|body/);
  });
});

describe('صفحة التطبيق ومساراتها (4.1 و4.2)', () => {
  it('صفحات التطبيق بلا Access-Control-Allow-Origin الافتراضي، والوسائط تبقيه', () => {
    const h = read('leaders-app/public/_headers');
    for (const path of ['/', '/org', '/x', '/verify']) expect(h, path).toContain(`\n${path}\n  Cache-Control: no-cache\n  ! Access-Control-Allow-Origin\n`);
    expect(h).toMatch(/\/media\/\*\n(?: {2}.*\n)*? {2}Access-Control-Allow-Origin: \*/);
  });
  it('favicon.ico وmanifest.json تُخدم بملفيها، ومسارات التطبيق من وضع الصفحة الواحدة في Pages لا من قاعدة /*', () => {
    const r = read('leaders-app/public/_redirects');
    for (const line of [/\/favicon\.ico\s+\/favicon\.svg\s+(200|301)/, /\/manifest\.json\s+\/manifest\.webmanifest\s+(200|301)/]) {
      expect(r.match(line), String(line)).not.toBeNull();
    }
    expect(r).not.toMatch(/^\/\*\s/m);
  });
});
