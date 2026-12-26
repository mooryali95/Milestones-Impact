// @vitest-environment jsdom
// المرحلة 16 من تصور الشاشات الخمس: الخبراء (الرأس وتبويباته، اللجان والتغطية، الرابط، أعمدة التصدير، وافتراض ExpertMatch)، بتصميم 2026-12-24
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));

const { default: Experts, expertTab } = await import('./screens/Experts.jsx');
const { attentionCount, RequestsBoard } = await import('./screens/ExpertMatch.jsx');
const { chosenColumns } = await import('./exports.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
const src = (p) => readFileSync(resolve(__dirname, p), 'utf8');
const H = 36e5;
const ago = (h) => new Date(Date.now() - h * H).toISOString();

const EXPERTS = [
  { id: 'e1', full_name: 'سارة', email: 's@x.com', phone: '0500', roles: ['coach'], dimensions: [], levels: [], committees: [], weekly_hours: null, status: 'active', created_at: '2026-10-01' },
  { id: 'e2', full_name: 'خالد', email: 'k@x.com', roles: ['mentor'], dimensions: [], levels: [], committees: [], weekly_hours: null, status: 'applied', created_at: '2026-10-02' },
];
const COMMITTEES = [
  { key: 'content', title: 'لجنة المحتوى', members: [{ id: 'e9', name: 'منى' }], ready: false, gaps: ['ينقصها مراجع للقياس'] },
  { key: 'measurement', title: 'لجنة القياس', members: [], ready: false, gaps: ['لا أعضاء بعد'] },
];
// طلب مقبول حديثًا: قائم لكنه لا يحتاج تدخلًا
const CALM = [{ id: 'r2', participant_id: 'p2', role: 'advisor', status: 'accepted', created_at: ago(30), accepted_at: ago(20), participants: { full_name: 'عمر' } }];
const HOT = [{ id: 'r1', participant_id: 'p1', role: 'coach', status: 'unmatched', created_at: ago(30), participants: { full_name: 'ليلى' } }, ...CALM];

beforeEach(() => {
  calls.length = 0; sessionStorage.clear(); localStorage.clear();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  window.location.hash = '#/leaders/experts';
  reply = { 'admin.experts': { success: true, experts: EXPERTS, committees: COMMITTEES }, 'admin.expert-requests': { success: true, requests: HOT } };
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const tabs = () => [...host.querySelectorAll('[role="tab"]')];
const tabOn = () => host.querySelector('[role="tab"][aria-selected="true"]').id;
const button = (t, within = host) => [...within.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => el.click()); await flush(); };
const remount = async (el) => { act(() => root.unmount()); root = createRoot(host); await mount(el); };
const screen = (p = {}) => <Experts canWrite onOpen={() => {}} onPerson={() => {}} {...p} />;

describe('expertTab: التبويب الظاهر', () => {
  it('الصريح يغلب، ثم رابط إلى طلبات الإسناد، ثم القائمة المختارة، وإلا من يعملون الآن', () => {
    expect(expertTab({ tab: 'committees', view: 'attention' })).toBe('committees');
    expect(expertTab({ tab: 'requests' })).toBe('requests');
    expect(expertTab({ view: 'attention' })).toBe('requests');
    // رابط بريد الإدارة وتنبيهها حين لا يُوجد خبير
    expect(expertTab({ view: 'requests' })).toBe('requests');
    expect(expertTab({ view: 'applied' })).toBe('applied');
    expect(expertTab({ view: 'all' })).toBe('all');
    expect(expertTab({})).toBe('active');
    // روابط الصفحة القديمة: ?tab=network
    expect(expertTab({ tab: 'network' })).toBe('active');
    expect(expertTab({ tab: 'bogus', view: 'bogus' })).toBe('active');
  });
  it('attentionCount يعد ما يحتاج تدخلًا وحده', () => {
    expect(attentionCount(HOT)).toBe(1);
    expect(attentionCount(CALM)).toBe(0);
    expect(attentionCount(null)).toBe(0);
  });
});

describe('شاشة الخبراء', () => {
  it('الرأس يقول من يعمل وما يحتاج تدخلًا، وفعله الذهبي يفتح طلبات الإسناد', async () => {
    await mount(screen());
    expect(host.querySelector('.stg h1, .stg h2').textContent).toBe('خبير واحد يعمل الآن');
    expect(host.querySelector('.stg').textContent).toContain('طلب إسناد يحتاج تدخلك');
    expect(tabOn()).toBe('ex-tab-active');
    expect(host.querySelectorAll('.stg-go').length).toBe(1);
    await click(host.querySelector('.stg-go'));
    expect(tabOn()).toBe('ex-tab-requests');
    expect(window.location.hash).toContain('tab=requests');
    expect(host.querySelector('.xm-board')).not.toBeNull();
    expect(host.querySelector('.xn-rows')).toBeNull();
    // ما أنت فيه لا يعرضه الفعل الذهبي: ينتقل إلى ما بعده
    expect(host.querySelector('.stg-go').textContent).toBe('راجع طلبات الانضمام');
  });

  it('تعذّر طلبات الإسناد يُقال ولا يُقرأ صفرًا', async () => {
    reply['admin.expert-requests'] = { success: false, message: 'عطل' };
    await mount(screen());
    expect(host.querySelector('.stg').textContent).toContain('تعذّرت قراءة طلبات الإسناد');
    expect(tabs().find((t) => t.id === 'ex-tab-requests').querySelector('b')).toBeNull();
  });

  it('اللجان بأعضائها وفجواتها، والتغطية بكل دور، ومن لم تُحدد طاقته رابط يصفّي القائمة', async () => {
    window.location.hash = '#/leaders/experts?tab=committees';
    await mount(screen());
    const page = host.querySelector('#ex-panel-committees');
    for (const t of ['لجنة المحتوى', 'منى', 'ينقصها مراجع للقياس', 'لجنة القياس', 'لا أعضاء بعد', 'من يعمل في كل دور', 'موجّه']) expect(page.textContent).toContain(t);
    expect(page.textContent.match(/لا أعضاء بعد/g).length).toBe(1);
    const cap = [...page.querySelectorAll('button')].find((b) => b.textContent.includes('لم تُحدد طاقته'));
    await click(cap);
    expect(window.location.hash).toContain('cap=none');
    expect(tabOn()).toBe('ex-tab-active');
    expect(host.querySelectorAll('.xn-rows > li').length).toBe(1);
  });

  it('سطر الخبير: حِمله من طاقته، وما زاد، ومن يخدم الآن، وتقييمه، وما ينتظر قراره', async () => {
    reply['admin.experts'] = { success: true, serving: 3, committees: [], experts: [
      { ...EXPERTS[0], weekly_hours: 4, load: { requests: 4, upcoming: 2, people: 3 }, rating: { avg: 4.6, count: 8 } },
      { ...EXPERTS[0], id: 'e3', full_name: 'هند', weekly_hours: 4, load: null, rating: null }] };
    reply['admin.expert-backlog'] = { success: true, experts: [{ id: 'e1', name: 'سارة', open: 3, oldest_days: 12, overdue: 2 }] };
    await mount(screen());
    const [a, b] = host.querySelectorAll('.xn-rows > li');
    expect(a.textContent).toContain('6 من 4 ساعات');
    expect(a.textContent).toContain('فوق طاقته بساعتين');
    expect(a.querySelector('.is-over')).not.toBeNull();
    expect(a.textContent).toContain('منذ 12 يومًا');
    expect(a.textContent).toContain('اثنان تجاوزا المهلة');
    expect(a.textContent).toContain('4.6');
    // تعذّر الحِمل لا يُرسم صفرًا
    expect(b.textContent).toContain('تعذّرت قراءة حِمله');
    expect(b.querySelector('.xn-bar')).toBeNull();
    expect(host.querySelector('.stg').textContent).toContain('خبيران يخدمان 3 مشاركين');
    expect(host.querySelector('.stg').textContent).toContain('خبير واحد فوق طاقته');
  });

  it('تعذّر ما ينتظر قرار الخبراء يُقال مرة، والقائمة تبقى', async () => {
    reply['admin.expert-backlog'] = { success: false, message: 'عطل' };
    await mount(screen());
    expect(host.querySelectorAll('.xn-rows > li').length).toBe(1);
    expect(host.querySelector('#ex-panel-active [role="alert"], #ex-panel-active .la-err').textContent).toContain('عطل');
  });

  // خبير حِمله مقروء ولا شيء ينتظره: الرأس مطمئن بعد قراءة المصادر كلها وحدها
  const CLEAR = { success: true, serving: 0, committees: [], experts: [{ ...EXPERTS[0], load: { requests: 0, upcoming: 0, people: 0 }, rating: null }] };
  const head = () => host.querySelector('.stg').textContent;
  it('«لا شيء يحتاج تدخلك» لا يُقال قبل اكتمال القراءة ولا مع تعذّرها', async () => {
    reply['admin.experts'] = CLEAR;
    reply['admin.expert-requests'] = { success: true, requests: CALM };
    reply['admin.expert-backlog'] = { success: true, experts: [] };
    await mount(screen());
    expect(head()).toContain('لا شيء يحتاج تدخلك');
    const cases = [
      [{ 'admin.expert-requests': () => new Promise(() => {}) }, 'نقرأ ما يحتاج تدخلك'],
      [{ 'admin.expert-backlog': () => new Promise(() => {}) }, 'نقرأ ما يحتاج تدخلك'],
      [{ 'admin.expert-backlog': { success: false, message: 'عطل' } }, 'تعذّرت قراءة ما ينتظر الخبراء'],
      [{ 'admin.experts': { ...CLEAR, serving: null, experts: [{ ...EXPERTS[0], load: null }] } }, 'تعذّرت قراءة حِمل الخبراء'],
    ];
    const base = reply;
    for (const [over, said] of cases) {
      reply = { ...base, ...over };
      await remount(screen());
      expect(head(), said).toContain(said);
      expect(head(), said).not.toContain('لا شيء يحتاج تدخلك');
    }
  });

  it('تعذّر قائمة الخبراء يُبقي التبويبات وطلبات الإسناد ودعوة خبير', async () => {
    reply['admin.experts'] = { success: false, message: 'عطل' };
    await mount(screen());
    expect(head()).toContain('تعذّرت قراءة الخبراء');
    expect(head()).not.toContain('لا شيء يحتاج تدخلك');
    expect(tabs().map((t) => t.id.replace('ex-tab-', ''))).toEqual(['active', 'applied', 'requests', 'committees', 'all']);
    expect(host.querySelector('#ex-panel-active').textContent).toContain('عطل');
    expect(button('ادعُ خبيرًا')).toBeTruthy();
    await click(host.querySelector('.stg-go'));
    expect(host.querySelectorAll('.xm-rows > li').length).toBe(1);
  });

  it('تعذّر قراءة التقييمات لا يُقرأ «لم يُقيَّم»', async () => {
    reply['admin.experts'] = CLEAR;
    await mount(screen());
    expect(host.querySelector('.xn-rows').textContent).toContain('لم يُقيَّم');
    reply['admin.experts'] = { ...CLEAR, ratings_failed: true };
    await remount(screen());
    expect(host.querySelector('.xn-rows').textContent).toContain('تعذّرت قراءة تقييمه');
    expect(host.querySelector('.xn-rows').textContent).not.toContain('لم يُقيَّم');
  });

  it('التبويبات بأعدادها، والقائمة في الرابط، ولكل حالة مكان', async () => {
    await mount(screen());
    expect(tabs().map((t) => t.id.replace('ex-tab-', ''))).toEqual(['active', 'applied', 'requests', 'committees', 'all']);
    expect(tabs().map((t) => t.querySelector('b')?.textContent ?? '')).toEqual(['1', '1', '1', '', '2']);
    expect(window.location.hash).not.toContain('view=');
    await click(tabs()[1]);
    expect(window.location.hash).toContain('view=applied');
    expect(host.querySelector('.xn-rows').textContent).toContain('خالد');
    await click(tabs()[4]);
    expect(host.querySelectorAll('.xn-rows > li').length).toBe(2);
  });

  it('?view=attention و?view=requests يفتحان الطلبات ولو لم يحتج شيء تدخلًا', async () => {
    reply['admin.expert-requests'] = { success: true, requests: CALM };
    window.location.hash = '#/leaders/experts?view=attention';
    await mount(screen());
    expect(tabOn()).toBe('ex-tab-requests');
    // العرض الصريح فارغ ويبقى: خبر طيب لا قفز
    expect(host.querySelector('.xm-board').textContent).toContain('لا طلب يحتاج تدخلًا الآن');
    expect(host.querySelector('.xm-board [aria-pressed="true"]').textContent).toMatch(/يحتاج تدخلًا/);
    act(() => root.unmount()); root = createRoot(host); sessionStorage.clear();
    window.location.hash = '#/leaders/experts?view=requests';
    await mount(screen());
    expect(tabOn()).toBe('ex-tab-requests');
  });

  it('من لا يُوجد في القائمة وهو في غيرها: يُقال ويُفتح في «الكل»', async () => {
    window.location.hash = '#/leaders/experts?q=خالد';
    await mount(screen());
    expect(host.querySelector('.xn-rows')).toBeNull();
    await click(button('اعرض خبيرًا واحدًا في الكل'));
    expect(tabOn()).toBe('ex-tab-all');
    expect(host.querySelector('.xn-rows').textContent).toContain('خالد');
  });

  it('لجنة بلا أعضاء: «أضف عضوًا» يفتح نموذج الخبير واللجنة محددة؛ ومن لا يكتب يرى النص وحده', async () => {
    window.location.hash = '#/leaders/experts?tab=committees';
    await mount(screen());
    const add = [...host.querySelectorAll('button')].filter((b) => b.textContent === 'أضف عضوًا');
    expect(add.length).toBe(2);
    await click(add[1]);
    const form = host.querySelector('.ex-form');
    expect(form).not.toBeNull();
    expect([...form.querySelectorAll('.ex-tg.on')].some((l) => l.textContent.includes('القياس'))).toBe(true);
    await remount(screen({ canWrite: false }));
    expect(host.querySelector('#ex-panel-committees').textContent).toContain('لا أعضاء بعد');
    expect(button('أضف عضوًا')).toBeUndefined();
    expect(button('ادعُ خبيرًا')).toBeUndefined();
  });

  it('الأسطر لا تعرض الجوال، واسم الخبير زر يفتح ملفه', async () => {
    const onOpen = vi.fn();
    window.location.hash = '#/leaders/experts?view=all';
    await mount(screen({ onOpen }));
    const t = host.querySelector('.xn-rows');
    expect(t.textContent).not.toContain('0500');
    await click([...t.querySelectorAll('button.stg-open')].find((b) => b.textContent === 'سارة'));
    expect(onOpen).toHaveBeenCalledWith('e1');
  });
});

describe('ملف الخبير', () => {
  const file = (o = {}) => ({ success: true, expert: { ...EXPERTS[1], updated_at: 'x', ...o }, activity: [], assignments: [], service: { hours: 2, participants: 1, attended: 1, upcoming: 0, reviews: {}, cost: null, recent: [] }, ratings: null });
  it('من ينتظر قرارك يُفتح على ملفه وفعله الذهبي «اعتماد»، وعدم القبول بجانبه', async () => {
    reply['admin.expert'] = file();
    await mount(screen({ expertId: 'e2' }));
    expect(tabOn()).toBe('xf-tab-file');
    expect(host.querySelector('.stg-go').textContent).toBe('اعتماد');
    await click(button('عدم القبول'));
    expect(calls.find(([a]) => a === 'admin.expert-set-status')[1]).toEqual({ id: 'e2', status: 'rejected' });
  });
  it('من يعمل يُفتح على عمله بلا فعل ذهبي، وإيقافه رابط', async () => {
    reply['admin.expert'] = file({ status: 'active' });
    await mount(screen({ expertId: 'e2' }));
    expect(tabOn()).toBe('xf-tab-work');
    expect(host.querySelector('.stg-go')).toBeNull();
    for (const t of ['إرسال دعوة', 'إيقاف مؤقت', 'إيقاف']) expect(button(t)).toBeTruthy();
    expect(host.querySelector('.ex-service').textContent).toContain('لم يُحدَّد سعر الساعة');
  });
  it('التنقل بين أقسام الملف لا يمحو ما كُتب في النموذج ولم يُحفظ', async () => {
    reply['admin.expert'] = file();
    await mount(screen({ expertId: 'e2' }));
    const name = () => [...host.querySelectorAll('.ex-form input')].find((i) => i.value.startsWith('خالد'));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name(), 'خالد المعدّل');
      name().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(host.querySelector('#xf-tab-work'));
    expect(host.querySelector('.ex-form').closest('[hidden]')).not.toBeNull();
    await click(host.querySelector('#xf-tab-file'));
    expect(host.querySelector('.ex-form').closest('[hidden]')).toBeNull();
    expect(name().value).toBe('خالد المعدّل');
  });
  it('من لا يكتب: لا فعل', async () => {
    reply['admin.expert'] = file();
    await mount(screen({ expertId: 'e2', canWrite: false }));
    expect(host.querySelector('.stg-go')).toBeNull();
    expect(button('إرسال دعوة')).toBeUndefined();
  });
});

describe('RequestsBoard: الافتراض غير الفارغ (ExpertMatch)', () => {
  it('«يحتاج تدخلًا» فارغ ولا عرض صريح: يُختار أول عرض فيه طلبات ويُعلن بسطر هادئ', async () => {
    reply['admin.expert-requests'] = { success: true, requests: CALM };
    await mount(<RequestsBoard canWrite onPerson={() => {}} />);
    expect(host.querySelector('[aria-pressed="true"]').textContent).toMatch(/^قائمة/);
    expect(host.querySelector('.flt-auto[role="status"]').textContent).toContain('لا شيء يحتاج تدخلك الآن');
    expect(host.querySelectorAll('.xm-rows > li').length).toBe(1);
    expect(JSON.stringify(sessionStorage)).not.toContain('"view":"live"');
  });
  it('فيه ما يحتاج تدخلًا: يبقى الافتراضي بلا سطر', async () => {
    await mount(<RequestsBoard canWrite onPerson={() => {}} />);
    expect(host.querySelector('[aria-pressed="true"]').textContent).toMatch(/يحتاج تدخلًا/);
    expect(host.querySelector('.flt-auto').textContent).toBe('');
  });
  it('عرض من الرابط يُحترم ولو كان فارغًا', async () => {
    reply['admin.expert-requests'] = { success: true, requests: CALM };
    await mount(<RequestsBoard canWrite onPerson={() => {}} view="attention" />);
    expect(host.querySelector('[aria-pressed="true"]').textContent).toMatch(/يحتاج تدخلًا/);
    expect(host.textContent).toContain('لا طلب يحتاج تدخلًا الآن');
  });
  it('اختيار صريح ينهي الآلي', async () => {
    reply['admin.expert-requests'] = { success: true, requests: CALM };
    await mount(<RequestsBoard canWrite onPerson={() => {}} />);
    const att = [...host.querySelectorAll('button[aria-pressed]')].find((b) => /يحتاج تدخلًا/.test(b.textContent));
    await act(async () => att.click());
    await flush();
    expect(att.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.flt-auto').textContent).toBe('');
  });
  it('البيانات المرفوعة من الشاشة لا تُطلب مرة ثانية', async () => {
    await mount(<RequestsBoard canWrite onPerson={() => {}} data={{ success: true, requests: HOT }} onReload={() => {}} />);
    expect(calls.filter(([a]) => a === 'admin.expert-requests').length).toBe(0);
    expect(host.querySelectorAll('.xm-rows > li').length).toBe(1);
  });
});

describe('التصدير والمصدر الواحد للنبرة', () => {
  it('البريد والجوال غير مختارين افتراضيًا', () => {
    const s = src('./screens/Experts.jsx');
    expect(s).toMatch(/key: 'email'[^}]*sensitive: true/);
    expect(s).toMatch(/key: 'phone'[^}]*sensitive: true/);
    const cols = [{ key: 'name' }, { key: 'email', sensitive: true }, { key: 'phone', sensitive: true }];
    expect(chosenColumns(cols, null).map((c) => c.key)).toEqual(['name']);
  });
  it('لا نبرة محلية في الشاشتين: StatusChip وSTATUS_TONE فقط', () => {
    for (const f of ['./screens/Experts.jsx', './screens/ExpertMatch.jsx']) {
      const s = src(f);
      expect(s).not.toMatch(/\bTONE\s*=\s*\{/);
      expect(s).not.toMatch(/la-chip \$\{/);
      expect(s).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
    }
  });
});
