import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_TOOLS, diamond, foundApps, ledger, toolName, toolState, toolsOf } from './eco.js';
import { ecoEligible, ecoEntitled, ecoLinks, ECO_LINKABLE, ECO_TICKET_RE } from '../../supabase/functions/leaders-api/eco.js';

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
  it('حال كل أداة: المرتبطة مفتوحة، وأدوات البرنامج بالاستحقاق، والمصفوفة باشتراك', () => {
    const none = { eligible: false, links: ['leaders'] };
    expect(toolState(tool('leaders'), none)).toMatchObject({ open: true, here: true });
    expect(toolState(tool('planner'), none)).toEqual({ open: false, note: 'يُفتح لك عند اعتماد مسارك' });
    expect(toolState(tool('planner'), { eligible: true, links: [] })).toEqual({ open: true, note: 'مفتوح لك مع البرنامج' });
    expect(toolState(tool('sspdf'), { eligible: false, links: ['sspdf'] })).toEqual({ open: true, note: 'مرتبط بملفك' });
    expect(toolState(tool('matrix'), { eligible: true, links: [] })).toEqual({ open: false, note: 'باشتراك' });
    expect(ledger({ eligible: true, links: ['leaders', 'matrix'] })).toEqual({ linked: 2, open: 4, total: 4 });
    expect(ledger(none)).toEqual({ linked: 1, open: 1, total: 4 });
  });
  it('الأدوات من سجل الخادم متى أتى: منتج جديد أو مفصول يظهر أو يختفي بلا تحديث للتطبيق', () => {
    expect(toolsOf({})).toBe(ECO_TOOLS);
    const s = { eligible: false, links: ['leaders', 'matrix'], found: { notes: true }, apps: [{ key: 'leaders', name: 'القادة', gate: 'home' }, { key: 'notes', name: 'المذكرات', gate: 'free', url: 'https://n' }] };
    expect(toolsOf(s).map((t) => t.key)).toEqual(['leaders', 'notes']);
    expect(toolName('notes', s)).toBe('المذكرات');
    expect(foundApps(s)).toEqual(['notes']);
    expect(toolState(s.apps[1], s)).toEqual({ open: true, note: 'مفتوح لكل عضو' });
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
    expect(eco).toContain("p_entitled: ecoEntitled(gate, await eligibleNow(p))");
    // الاستحقاق بقاعدة بوابة البرنامج نفسها: مسار معتمد وهو داخل البرنامج، من تسكيناته لا من حالته وحدها
    expect(eco).toContain("if (!inProgram(p.status)) return false;");
    expect(eco).toContain("return !error && approvalOf(data || []).approved;");
    expect(eco).toContain("if (!ECO_TICKET_RE.test(raw) || !ECO_REDEEM[app]) return no;");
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

describe('تلميح معيّن البوابة', () => {
  it('يظهر في أول ثلاث زيارات ثم يسكت، ويزول عند أول فتح', async () => {
    const mem = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) });
    const { doorHint } = await import('./eco.js');
    expect([doorHint.take(), doorHint.take(), doorHint.take(), doorHint.take()]).toEqual([true, true, true, false]);
    mem.clear(); expect(doorHint.take()).toBe(true); doorHint.done(); expect(doorHint.take()).toBe(false);
    vi.unstubAllGlobals();
  });
  it('هدف اللمس 44 والإطار دائم لا على التحويم وحده', () => {
    const css = src('leaders-app/src/eco.css');
    expect(css).toMatch(/\.eco-door \{[^}]*width: 44px; height: 44px/);
    expect(css).toMatch(/\.eco-door i \{[^}]*outline: 1px solid/);
  });
});
