// حراس المرحلة و: الموافقة تُسجَّل بنسختها، والمستويات لا تخرج للجهة بلا موافقة،
// والوثائق القانونية مربوطة من الدخول وبوابة الدفع والتذييل، والتنظيف الدوري موجود.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEGAL_PATH, POLICY_VERSION } from '../../supabase/functions/leaders-api/labels.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const api = (f) => read(`supabase/functions/leaders-api/${f}`);

describe('الموافقة', () => {
  const participant = api('participant.ts');
  it('نسخة السياسة بصيغة تاريخ، وتُسجَّل مع التسجيل بالبريد وبـGoogle وعند القبول اللاحق', () => {
    expect(POLICY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(participant.match(/await recordConsent\(p\.id[,)]/g)?.length).toBeGreaterThanOrEqual(3);
    expect(participant).toMatch(/consent_version: POLICY_VERSION/);
    expect(api('index.ts')).toMatch(/'consent\.accept': \(p\) => P\.consentAccept\(p\)/);
  });
  it('تعذّر حفظ الموافقة يرمي ولا تُعد مسجلة، والتسجيل لا يفشل بها بل تطلبها شاشة الموافقة', () => {
    expect(participant).not.toMatch(/'42703'/);
    expect(participant).toMatch(/must\(await db\.from\('participants'\)\.update\(fields\)\.eq\('id', participantId\), 'تعذّر حفظ موافقتك الآن، حاول بعد قليل'\);/);
    expect(participant.match(/await recordConsent\(p\.id\)\.catch\(\(e\) => console\.error\('register consent:', e\)\)/g)?.length).toBe(2);
    expect(participant).toMatch(/consented_at: 'consented_at' in p \? p\.consented_at : undefined/);
  });
  it('الإشعار قبل زرّي التسجيل، وشاشة الموافقة لمن سبق تسجيله', () => {
    const signIn = read('leaders-app/src/screens/SignIn.jsx');
    expect(signIn.match(/<ConsentNote action=/g)?.length).toBe(2);
    expect(signIn).toMatch(/LEGAL_PATH\.privacy/);
    expect(read('leaders-app/src/App.jsx')).toMatch(/consentNeed === 'first' && !me\.participant\.is_demo\) screen = <Consent/);
  });
});

describe('مشاركة المستويات مع الجهة', () => {
  // قرار المالك 2026-12-02: البوابة orgShared لا تشترط موافقة المشارك، وصلاحية المستويات تبقى بوابة المنسق
  it('المستويات تمر ببوابة orgShared في اللوحة وتقرير الأثر، والموافقة ليست شرطًا', () => {
    const coord = api('coordinator.ts');
    expect(coord).toMatch(/filter\(\(r: any\) => orgShared\(r\)\)\.map\(\(r: any\) => r\.id\)\)/);
    expect(api('org-share.js')).toMatch(/export const ORG_SHARE_CONSENT_REQUIRED = false;/);
    expect(coord).toMatch(/levels: shared\.has\(p\.id\) \? levelsBy\[p\.id\] \|\| null : null/);
    expect(coord).toMatch(/const paired = r\.participants\.filter\(\(p: any\) => p\.dimensions\);/);
    expect(coord).toMatch(/paired\.filter\(\(p: any\) => shared\.has\(p\.id\)\)/);
  });
  // D18: المسار مشتق من المستويات، فتوزيع المسارات في لوحة الجهة لا يعدّ إلا من خرجت مستوياته
  it('توزيع المسارات للجهة يعدّ من وافق وحده، لا by_track الإداري', () => {
    const coord = api('coordinator.ts');
    expect(coord).toMatch(/for \(const p of full\) if \(p\.levels && p\.track\) \{ byTrack\[p\.track\]/);
    expect(coord).toMatch(/funnel: d\.funnel, by_track: byTrack, track_titles: trackTitles, by_via: d\.by_via,/);
    expect(coord).not.toMatch(/by_track: d\.by_track/);
  });
  it('نص بوابة المنسق لا يشترط موافقة المشارك على المسارات والمستويات', () => {
    const portal = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(portal).not.toMatch(/من وافق من مشاركيك على اطّلاع/);
    expect(portal).not.toMatch(/بموافقة المشارك/);
    expect(portal).toMatch(/يظهر هنا مسار مشاركيك متى تحددت مستوياتهم/);
  });
  // المتوسط مع صفوف من وافق يكشف بالطرح نتيجة غير الموافقين إن قلّوا، فالصفوف بالأسماء تُحجب حينها
  it('أثر الجهة: لا صفوف بالأسماء إن كان غير الموافقين من المقيسين بين واحد وما دون حد الإخفاء', () => {
    const coord = api('coordinator.ts');
    expect(coord).toMatch(/const hidden = paired\.filter\(\(p: any\) => !shared\.has\(p\.id\)\)\.length;/);
    expect(coord).toMatch(/const named = scores && \(hidden === 0 \|\| hidden >= MIN_COHORT\);/);
    expect(read('leaders-app/src/screens/OrgPortal.jsx')).toMatch(/im\.rows_withheld &&/);
  });
  it('المفتاح بيد المشارك في «ملفي»', () => {
    expect(api('index.ts')).toMatch(/'org\.share-consent': \(p, b\) => P\.orgShareConsent\(p, b\)/);
    expect(read('leaders-app/src/screens/Profile.jsx')).toMatch(/call\('org\.share-consent', \{ share: on \}\)/);
  });
});

describe('الوثائق القانونية والإفصاح', () => {
  it('صفحات الخصوصية والشروط والاسترداد في التطبيق بمساراتها، ومربوطة من التذييل وبوابة الدفع', () => {
    const legal = read('leaders-app/src/screens/Legal.jsx');
    for (const k of ['privacy', 'terms', 'refund']) expect(legal).toContain(LEGAL_PATH[k]);
    for (const s of ['Supabase', 'Resend', 'Creem', 'Google', 'Cloudflare', '90 يومًا', 'حماية البيانات الشخصية']) expect(legal).toContain(s);
    const app = read('leaders-app/src/App.jsx');
    expect(app).toMatch(/startsWith\(`\$\{LEGAL_PATH\.index\}\/`\)\) return <Shell tag="الخصوصية والشروط"><Legal \/>/);
    expect(app.match(/<LegalLink \/>/g)?.length).toBe(2);
    const paywall = read('leaders-app/src/screens/Paywall.jsx');
    expect(paywall).toMatch(/ضريبة القيمة المضافة/);
    expect(paywall).toMatch(/LEGAL_PATH\.refund/);
  });
});

describe('التنظيف الدوري', () => {
  it('مع التذكير الأسبوعي: التحديات والجلسات المنتهية وسجلات التحقق وعناوين القراءة بعد 90 يومًا', () => {
    const sys = api('system.ts');
    expect(sys).toMatch(/RETENTION_DAYS = 90/);
    for (const t of ['email_challenges', 'coordinator_challenges', 'expert_challenges', 'webauthn_challenges', 'auth_sessions', 'coordinator_sessions', 'expert_sessions', 'certificate_checks', 'handbook_views']) expect(sys).toContain(`'${t}'`);
    expect(api('index.ts')).toMatch(/purge: await S\.purge\(\)/);
  });
});
