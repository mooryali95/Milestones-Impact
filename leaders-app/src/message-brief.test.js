// مضمون الرسالة في مراكز الرسائل (message-brief.js): لا ترويسة ولا توقيع ولا حقوق ولا رابط خام، لكل الأدوار
import { describe, expect, it } from 'vitest';
import { briefOf, cleanMessage, groupMessages } from '../../supabase/functions/_shared/message-brief.js';

const SAMPLE = 'Milestone Impact\nCAPSTONE\nطلب تحديث لوثيقة معتمدة\nاقترح أمادو كيمتوري تحديثًا لفصول وثيقة مبادرة «مركز الخير» المعتمدة، ومعه سببه.\nافتح الوثيقة: https://leaders.sunkvalue.com/x\nMilestone Impact\nمن النية... إلى الأثر\nmi@sunkvalue.com: mailto:mi@sunkvalue.com\n© Milestone Impact 2026 · جميع الحقوق محفوظة.';

describe('cleanMessage: الرسائل المخزنة قبل التنظيف', () => {
  it('العينة الحرفية تصير مضمونها وحده وزر فعل', () => {
    const r = cleanMessage(SAMPLE, { title: 'طلب تحديث لوثيقة معتمدة' });
    expect(r.body).toBe('اقترح أمادو كيمتوري تحديثًا لفصول وثيقة مبادرة «مركز الخير» المعتمدة، ومعه سببه.');
    expect(r.action).toEqual({ label: 'افتح الوثيقة', href: 'https://leaders.sunkvalue.com/x' });
  });
  it('بلا عنوان يبقى سطر العنوان، ولا يبقى شيء من الإطار', () => {
    const { body } = cleanMessage(SAMPLE);
    for (const bad of ['Milestone', 'CAPSTONE', '©', 'mailto', 'http', 'sunkvalue', 'من النية', 'حقوق']) expect(body).not.toContain(bad);
    expect(body.split('\n')).toHaveLength(2);
  });
  it('التحية والتذييل وإيقاف البريد وسطر التجاهل تسقط، والجملة ذات الرابط تبقى بلا رابط', () => {
    const t = 'أهلًا سارة،\nاعتُمد بندك.\nراجعه https://x.test/a اليوم\nإن لم تطلب هذه الرسالة فتجاهلها، ولن يتغير شيء في حسابك.\nاختر ما يصلك بالبريد من مركز الرسائل: https://x.test/p\nYOUR JOURNEY';
    const r = cleanMessage(t);
    expect(r.body).toBe('اعتُمد بندك.\nراجعه اليوم');
    expect(r.action.href).toBe('https://x.test/a');
  });
  it('مقتطف جديد (messageBrief): السطر الأخير «التسمية: الرابط» يصير زر الفعل', () => {
    const r = cleanMessage('بقي يومان على موعد التسليم.\nافتح رحلتك: https://leaders.test/journey', { title: 'تذكير' });
    expect(r.body).toBe('بقي يومان على موعد التسليم.');
    expect(r.action).toEqual({ label: 'افتح رحلتك', href: 'https://leaders.test/journey' });
  });
  it('نص لجنة التحكيم الثابت يبقى كما هو', () => {
    expect(cleanMessage('ملخصك جاهز للمراجعة.').body).toBe('ملخصك جاهز للمراجعة.');
  });
});

describe('briefOf', () => {
  it('يقص عند حد كلمة ويعلم بالمزيد', () => {
    const long = 'كلمة '.repeat(100).trim();
    const { brief, more } = briefOf(long);
    expect(more).toBe(true);
    expect(brief.length).toBeLessThanOrEqual(240);
    expect(brief.endsWith('…')).toBe(true);
    expect(briefOf('قصير').more).toBe(false);
  });
  it('أكثر من ثلاثة أسطر خلف المزيد', () => expect(briefOf('أ\nب\nج\nد').more).toBe(true));
});

describe('groupMessages', () => {
  it('المتكرر في اليوم نفسه عنصر واحد بعدد، وغير المقروء يغلب', () => {
    const base = { category: 'journey', ref: 'r1', title: 'ت' };
    const g = groupMessages([
      { ...base, id: 'a', created_at: '2026-12-10T10:00:00Z', read_at: 'x' },
      { ...base, id: 'b', created_at: '2026-12-10T09:00:00Z', read_at: null },
      { ...base, id: 'c', created_at: '2026-12-08T09:00:00Z', read_at: null },
      { ...base, id: 'd', ref: 'r2', created_at: '2026-12-10T09:00:00Z', read_at: null },
    ]);
    expect(g.map((x) => [x.id, x.count])).toEqual([['a', 2], ['c', 1], ['d', 1]]);
    expect(g[0].ids).toEqual(['a', 'b']);
    expect(g[0].read_at).toBe(null);
  });
});

describe('cleanMessage: التحية وسطر العين لا يأخذان المضمون معهما', () => {
  it('جملة تبدأ بتحية فيها مضمون تبقى، والتحية الوحيدة لا تُفرغ الرسالة', () => {
    expect(cleanMessage('مرحبًا بك في برنامج القادة').body).toBe('مرحبًا بك في برنامج القادة');
    expect(cleanMessage('مرحبًا بك').body).toBe('مرحبًا بك');
    expect(cleanMessage('أهلًا سارة،\nموعدك غدًا').body).toBe('موعدك غدًا');
    expect(cleanMessage('أهلًا محمد بن علي\nموعدك غدًا').body).toBe('موعدك غدًا');
  });
  it('سطر لاتيني كبير من المضمون يبقى، وعين القالب وحدها تسقط', () => {
    expect(cleanMessage('KPI\nOKR 2026\nYOUR JOURNEY').body).toBe('KPI\nOKR 2026');
    expect(cleanMessage('CAPSTONE\nSECURE ACCESS\nنص').body).toBe('نص');
  });
});
