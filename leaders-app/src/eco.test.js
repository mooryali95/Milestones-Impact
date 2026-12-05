import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_NOTE, ECO_TOOLS, diamond, foundApps, ledger, toolName, toolState, toolsOf } from './eco.js';
import { ecoEligible, ecoEntitled, ecoLinks, ecoToolApps, ECO_LINKABLE, ECO_TICKET_RE, ECO_TOKEN_RE } from '../../supabase/functions/leaders-api/eco.js';

const src = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const tool = (k) => ECO_TOOLS.find((t) => t.key === k);

describe('المنظومة في القادة: المنطق', () => {
  it('الاستحقاق لمن في البرنامج أو أنهاه وحدهما', () => {
    expect(['placed', 'enrolled', 'completed'].every(ecoEligible)).toBe(true);
    expect(['registered', 'profiled', 'pending_approval', 'suspended', 'withdrawn', undefined].some(ecoEligible)).toBe(false);
  });
  it('ما يُطلب ربطه يُنقّى: الأدوات المعروفة وحدها وبلا تكرار', () => {
    expect(ecoLinks(['planner', 'planner', 'leaders', 'admin', 'sspdf'])).toEqual(['planner', 'sspdf']);
    expect(ecoLinks('planner')).toEqual([]);
    expect(ECO_LINKABLE).toEqual(['matrix', 'planner', 'sspdf']);
  });
  it('ما وُجد ولم يُربط يُعرض للتأكيد', () => {
    expect(foundApps({ found: { matrix: true, planner: true, sspdf: false }, links: ['leaders', 'planner'] })).toEqual(['matrix']);
    expect(foundApps(null)).toEqual([]);
  });
  it('حال كل أداة: المفتوحة لكل عضو مفتوحة، وأداة البرنامج بالاستحقاق، والمصفوفة بعضويتها، والمفتوح بجملة واحدة', () => {
    const none = { eligible: false, links: ['leaders'] };
    expect(toolState(tool('leaders'), none)).toMatchObject({ open: true, here: true });
    // الهوية المفتوحة (قرار المالك 2026-12-05): المخطِّط وSSPDF لكل عضو، اعتُمد مساره أو لا
    expect(toolState(tool('planner'), none)).toEqual({ open: true, note: 'مفتوح لك' });
    expect(toolState(tool('sspdf'), none)).toEqual({ open: true, note: 'مفتوح لك' });
    // وأداة بوابتها البرنامج (إن أُضيفت في السجل) تبقى بالاستحقاق أو الربط أو المنحة
    const prog = { key: 'lab', name: 'المختبر', gate: 'program' };
    expect(toolState(prog, none)).toEqual({ open: false, note: 'يُفتح لك عند اعتماد مسارك' });
    expect(toolState(prog, { eligible: true, links: [] })).toEqual({ open: true, note: 'مفتوح لك' });
    expect(toolState(tool('sspdf'), { eligible: false, links: ['sspdf'] })).toEqual({ open: true, note: 'مفتوح لك' });
    expect(toolState(tool('matrix'), { eligible: false, links: ['matrix'] })).toEqual({ open: true, note: 'مفتوح لك' });
    expect(ECO_NOTE).toEqual({ here: 'أنت هنا', open: 'مفتوح لك', matrix: 'بعضوية المصفوفة', later: 'يُفتح لك عند اعتماد مسارك' });
    expect(toolState(tool('matrix'), { eligible: true, links: [] })).toEqual({ open: false, note: 'بعضوية المصفوفة' });
    // الممنوحة من سجل المنح مفتوحة لغير المستحق بالبرنامج، وغير الممنوحة كما كانت
    expect(toolState(prog, { eligible: false, links: [], granted: ['lab'] })).toEqual({ open: true, note: 'مفتوح لك' });
    expect(toolState(prog, { eligible: false, links: [], granted: ['planner'] })).toEqual({ open: false, note: 'يُفتح لك عند اعتماد مسارك' });
    expect(ledger({ eligible: true, links: ['leaders', 'matrix'] })).toEqual({ linked: 2, open: 4, total: 4 });
    expect(ledger(none)).toEqual({ linked: 1, open: 3, total: 4 });
  });
  it('الأدوات من سجل الخادم متى أتى: منتج جديد أو مفصول يظهر أو يختفي بلا تحديث للتطبيق', () => {
    expect(toolsOf({})).toBe(ECO_TOOLS);
    const s = { eligible: false, links: ['leaders', 'matrix'], found: { notes: true }, apps: [{ key: 'leaders', name: 'القادة', gate: 'home' }, { key: 'notes', name: 'المذكرات', gate: 'free', url: 'https://n' }] };
    expect(toolsOf(s).map((t) => t.key)).toEqual(['leaders', 'notes']);
    expect(toolName('notes', s)).toBe('المذكرات');
    expect(foundApps(s)).toEqual(['notes']);
    expect(toolState(s.apps[1], s)).toEqual({ open: true, note: 'مفتوح لك' });
    expect(ledger(s)).toEqual({ linked: 1, open: 2, total: 2 });
  });
  it('استحقاق الأداة ببوابتها: المجاني لكل عضو، وأدوات البرنامج لمن فيه، والمدفوع لا يُمنح من هنا', () => {
    expect(ecoEntitled('free', false)).toBe(true);
    expect([ecoEntitled('program', true), ecoEntitled('program', false), ecoEntitled('program', 'placed')]).toEqual([true, false, false]);
    expect([ecoEntitled('subscription', true), ecoEntitled('home', true), ecoEntitled(undefined, true)]).toEqual([false, false, false]);
    expect(ECO_TICKET_RE.test('A'.repeat(43))).toBe(true);
    expect(ECO_TICKET_RE.test('A'.repeat(42))).toBe(false);
  });
  it('معيّن القص: أربعة رؤوس حول المركز', () => {
    expect(diamond(100, 50, 10)).toBe('polygon(100px 40px, 110px 50px, 100px 60px, 90px 50px)');
  });
});

describe('المنظومة في القادة: الحراسة', () => {
  const index = src('supabase/functions/leaders-api/index.ts');
  it('الأفعال الثلاثة مصنفة: للحساب، وبلا بوابة دفع، والتجريبي يقرأ الحال ولا ينضم', () => {
    const set = (name) => index.slice(index.indexOf(`const ${name} = new Set(`), index.indexOf(']);', index.indexOf(`const ${name} = new Set(`)));
    for (const a of ['eco.state', 'eco.join', 'eco.leave']) { expect(set('GATE_ACCOUNT'), a).toContain(`'${a}'`); expect(set('PAY_FREE'), a).toContain(`'${a}'`); }
    expect(set('DEMO_OPEN')).toContain("'eco.state'");
    for (const a of ['eco.join', 'eco.leave']) expect(set('DEMO_BLOCKED'), a).toContain(`'${a}'`);
  });
  it('العبور: التذكرة تصدر من جلسة العضو باستحقاق يُحسب على الخادم، والاستبدال فعل مفتوح يرد ردًّا واحدًا عند أي فشل', () => {
    const eco = src('supabase/functions/leaders-api/eco.ts');
    // الإصدار دالة واحدة للطريقين، والاستحقاق يُحسب فيها على الخادم: للمشارك من تسكيناته، ولمستخدم الأداة من حساب القادة بالبريد نفسه
    expect(eco).toContain("p_entitled: ecoEntitled(gate, await eligible()) || (await grantsOf(email)).includes(app) });");
    // المنحة من سجل المنح على الخادم وحده (eco_granted)، وتعذّر قراءته لا يفتح شيئًا
    expect(eco).toContain("const { data, error } = await pub().rpc('eco_granted', { p_email: email });");
    expect(eco).toContain("return !error && Array.isArray(data) ? data.filter((k: unknown) => typeof k === 'string') : [];");
    expect(eco).not.toMatch(/b\.granted/);
    // الهوية المفتوحة (قرار المالك 2026-12-05): الدعوة والانضمام من الأداة لا يشترطان حسابًا في القادة، والإثبات جلسة الأداة الموثقة وحدها
    expect(eco).toContain("invite: s?.member !== true, apps:");
    expect(eco).not.toMatch(/eco_unknown|acct\.known\)/);
    expect(eco).toContain("if (!u) throw new Fail('سجّل الدخول أولًا ثم ادخل المنظومة', 401, 'eco_auth');");
    expect(eco).toContain("return issueTicket(p.email, app, b, () => eligibleNow(p), ['participant', p.id], { app }, hop);");
    expect(eco).toContain("return issueTicket(u.email, app, b, async () => (await toolAccount(u.email)).eligible, ['system', u.email], { app, from }, hop);");
    expect(eco.match(/rpc\('eco_ticket_issue'/g).length).toBe(1);
    expect(eco).toContain("await audit(actor[0], actor[1], 'eco.ticket', 'eco_tickets', null, null, meta);");
    expect(eco).toContain('const ECO_HOP = new Set<string>();');
    // الاستحقاق بقاعدة بوابة البرنامج نفسها: مسار معتمد وهو داخل البرنامج، من تسكيناته لا من حالته وحدها
    expect(eco).toContain("if (!inProgram(p.status)) return false;");
    expect(eco).toContain("return !error && approvalOf(data || []).approved;");
    expect(eco).toContain("if (!ECO_TICKET_RE.test(raw) || !ECO_REDEEM[app]) return fail('shape');");
    // الرد واحد عند أي فشل، وسببه يذهب إلى سجل الدالة بلا هوية لا إلى الطالب
    expect(eco).toContain("const fail = (why: string) => { note('redeem', app, why); return { success: true, ok: false }; };");
    expect(eco).toContain("console.log(JSON.stringify({ eco: step, app: ECO_REDEEM[app] ? app : 'other', ok: false, why }));");
    expect(eco).toContain("const ECO_REDEEM: Record<string, string> = { planner: 'eco_planner_account', sspdf: 'eco_auth_account' };");
    expect(eco).not.toMatch(/b\.entitled|b\.gate|b\.status/);
    expect(index).toContain("'eco.redeem': (b) => ECO.redeem(b),");
    const set = (name) => index.slice(index.indexOf(`const ${name} = new Set(`), index.indexOf(']);', index.indexOf(`const ${name} = new Set(`)));
    expect(set('GATE_ACCOUNT')).toContain("'eco.ticket'");
    expect(set('DEMO_BLOCKED')).toContain("'eco.ticket'");
    // نطاقات الأدوات تُسمح للاستبدال وحده، ومفاتيح المرور تبقى على نطاقات القادة
    const core = src('supabase/functions/leaders-api/core.ts');
    expect(core).toContain('CONFIG.origins.concat(CONFIG.adminOrigins, CONFIG.ecoOrigins)');
    expect(src('supabase/functions/leaders-api/passkeys.ts')).not.toContain('ecoOrigins');
  });
  it('البريد من الجلسة لا من الطلب، والانضمام لبريد موثق وحده', () => {
    const eco = src('supabase/functions/leaders-api/eco.ts');
    expect(eco).toContain("p_email: p.email, p_app: 'leaders', p_ref: String(p.id), p_links: ecoLinks(b.links)");
    expect(eco).toContain('!p.email_verified_at');
    expect(eco).not.toMatch(/b\.email|b\.ref\b|p_email: b\./);
  });
  it('الطبقة تُحمَّل عند الطلب، والتطبيق تحتها ساكن، والحركة تحترم تفضيل تقليلها', () => {
    const app = src('leaders-app/src/App.jsx');
    expect(app).toContain("const EcoGate = lazyView(() => import('./EcoGate.jsx'));");
    expect(app).toContain('{me && eco && <button type="button" className="eco-door"');
    const gate = src('leaders-app/src/EcoGate.jsx');
    expect(gate).toContain('app.inert = true');
    expect(gate).toContain("if (calm()) { setHubOn(true); setPhase('hub'); return undefined; }");
  });
});

describe('معيّن البوابة على الهاتف', () => {
  it('هدف اللمس 44، بلا إطار ولا كلمة، ووهجه داخل تفضيل الحركة', () => {
    const css = src('leaders-app/src/eco.css'), app = src('leaders-app/src/App.jsx');
    expect(css).toMatch(/\.eco-door \{[^}]*width: 44px; height: 44px/);
    expect(css).not.toContain('eco-door-hint'); expect(app).not.toContain('eco-door-hint');
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.eco-door::before \{ animation: eco-breath/);
  });
  it('التركيز حلقة ظاهرة 2px كحلقة الأدوات، وتخفيف الحركة يوقف انتقالات المعيّن وهو خارج .eco-root', () => {
    const css = src('leaders-app/src/eco.css'), tools = src('SSPDF/src/index.css');
    expect(css).toContain('.eco-door:focus-visible i { outline: 2px solid currentColor; outline-offset: 3px; }');
    expect(tools).toContain('.eco-door:focus-visible i{outline:2px solid currentColor;outline-offset:3px}');
    expect(css).not.toMatch(/\.eco-door:focus-visible i \{[^}]*box-shadow/);
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.eco-door::before, .eco-door i { transition: none; }');
    // كل ما ينتقل في المعيّن مذكور في القاعدة
    const moving = [...css.slice(0, css.lastIndexOf('@media (prefers-reduced-motion: reduce)')).matchAll(/(\.eco-door[^,{]*) \{[^}]*transition:/g)].map((m) => m[1]);
    expect(moving).toEqual(['.eco-door::before', '.eco-door i']);
  });
  it('لا قائمة ربط مكررة في العميل: مصدرها الخادم وحده', () => {
    expect(src('leaders-app/src/eco.js')).not.toContain('ECO_LINKABLE');
    expect(ECO_TOOLS.map((t) => t.key)).toEqual(['leaders', 'planner', 'sspdf', 'matrix']);
    expect(toolsOf(null)).toBe(ECO_TOOLS);
  });
});

describe('المنظومة من داخل الأدوات (د3)', () => {
  const apps = [
    { key: 'leaders', name: 'القادة', about: '', url: 'https://l', gate: 'home', sso: false, latin: false },
    { key: 'planner', name: 'المخطِّط', about: '', url: 'https://p', gate: 'program', sso: true, latin: false },
    { key: 'sspdf', name: 'SSPDF', about: '', url: 'https://s', gate: 'program', sso: true, latin: true },
    { key: 'matrix', name: 'المصفوفة', about: '', url: 'https://m', gate: 'subscription', sso: false, latin: false },
  ];
  const by = (list, k) => list.find((a) => a.key === k);
  it('الأداة لا ترى نفسها، والمدفوع يبقى مدفوعًا والمجاني مع البرنامج لمستحقه أو لصاحب حساب قائم', () => {
    const none = ecoToolApps(apps, {}, [], 'planner', false);
    expect(none.map((a) => a.key)).toEqual(['leaders', 'sspdf', 'matrix']);
    expect(by(none, 'sspdf')).toMatchObject({ open: false, cross: false });
    expect(by(none, 'matrix')).toMatchObject({ open: false, cross: false });
    expect(by(ecoToolApps(apps, {}, [], 'planner', true), 'sspdf')).toMatchObject({ open: true, cross: true });
    expect(by(ecoToolApps(apps, { sspdf: true }, [], 'planner', false), 'sspdf')).toMatchObject({ open: true, cross: true });
    expect(by(ecoToolApps(apps, {}, [], 'planner', true), 'matrix').open).toBe(false);
    expect(by(ecoToolApps(apps, { matrix: true }, [], 'planner', false), 'matrix')).toMatchObject({ open: true, cross: false });
  });
  it('القادة رابط عادي بلا تذكرة، والسجل الفارغ لا يرمي', () => {
    expect(by(ecoToolApps(apps, {}, [], 'sspdf', true), 'leaders')).toMatchObject({ open: true, cross: false });
    expect(ecoToolApps(null, null, null, 'planner', true)).toEqual([]);
    // الممنوحة من سجل المنح مفتوحة بعبور لغير المستحق بالبرنامج، وغيرها كما كانت، وما ليس قائمة لا يفتح شيئًا
    expect(by(ecoToolApps(apps, {}, [], 'planner', false, ['sspdf']), 'sspdf')).toMatchObject({ open: true, cross: true });
    expect(by(ecoToolApps(apps, {}, [], 'sspdf', false, ['sspdf']), 'planner').open).toBe(false);
    expect(by(ecoToolApps(apps, {}, [], 'planner', false, 'sspdf'), 'sspdf').open).toBe(false);
  });
  it('شكل رمز الجلسة يُفحص قبل سؤال خادم الدخول، والبريد من الجلسة لا من الطلب', () => {
    expect(ECO_TOKEN_RE.test('aaaaaaaaaaaa.bbbbbbbbbbbb.cccccccccccc')).toBe(true);
    for (const bad of ['', 'abc', 'a.b.c', 'aaaaaaaaaaaa.bbbbbbbbbbbb', 'aaaa aaaaaaaa.bbbbbbbbbbbb.cccccccccccc']) expect(ECO_TOKEN_RE.test(bad)).toBe(false);
    const eco = src('supabase/functions/leaders-api/eco.ts');
    const tool = eco.slice(eco.indexOf('async function toolUser'));
    expect(tool).toContain('auth.getUser(tok)');
    expect(tool).toContain('!u.email_confirmed_at');
    expect(tool).not.toMatch(/b\.email/);
    expect(tool).toContain("if (!ECO_REDEEM[app] || app === from)");
    const index = src('supabase/functions/leaders-api/index.ts');
    for (const a of ['state', 'join', 'ticket']) expect(index).toContain(`'eco.tool.${a}': (b) => ECO.tool${a[0].toUpperCase()}${a.slice(1)}(b),`);
  });
});
