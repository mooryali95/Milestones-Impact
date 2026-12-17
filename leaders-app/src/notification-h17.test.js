// H17: مقتطف الإشعار من النص المصدر بلا سطر المعاينة ولا رموز خام ولا قص في وسط كلمة، و«ينتظرك» يحمل مرجعًا يغلقه
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeEntities, excerptOf, mailShell, mailText, plainText } from '../../supabase/functions/_shared/mail.ts';
import { xpActionAnchor } from './screens/xp-anchors.js';

const api = join(__dirname, '../../supabase/functions/leaders-api');
const read = (f) => readFileSync(join(api, f), 'utf8');

describe('H17 مقتطف الإشعار', () => {
  it('سطر المعاينة المخفي وذيله لا يدخلان النص', () => {
    const t = plainText(mailShell('أهلًا سارة', mailText('سلّم أحمد بطاقته.'), { preheader: 'بطاقة مبادرة بانتظار اعتمادك' }));
    expect(t).not.toContain('بطاقة مبادرة بانتظار اعتمادك');
    expect(t).toContain('سلّم أحمد بطاقته.');
    expect(t).not.toMatch(/&[a-z#0-9]+;/i);
    expect(t).not.toMatch(/[​-‏ ]/);
  });
  it('يفك الرموز المسماة والرقمية ويحذف ما لا يُرى، ويبقي غير المعروف', () => {
    expect(decodeEntities('أ&zwnj;ب&nbsp;ج &amp; &#1583; &#x62F; &hellip; &laquo;س&raquo; &#8203;')).toBe('أب ج & د د … «س» ');
    expect(decodeEntities('&foo; R&D')).toBe('&foo; R&D');
    expect(plainText('<p>A &amp;amp; B</p>')).toBe('A &amp; B');
  });
  it('القص عند حد كلمة بعلامة حذف، والقصير كما هو', () => {
    expect(excerptOf('نص قصير', 600)).toBe('نص قصير');
    const long = 'كلمة طويلة '.repeat(100);
    const e = excerptOf(long, 50);
    expect(e.length).toBeLessThanOrEqual(50);
    expect(e.endsWith('…')).toBe(true);
    expect(long.startsWith(e.slice(0, -1))).toBe(true);
    expect(e.slice(0, -1)).toMatch(/(كلمة|طويلة)$/);
  });
  it('الإشعار يكتب مقتطفه بـ messageBrief (مضمون البريد عبر excerptOf) لا بقص slice', () => {
    const core = read('core.ts');
    expect(core).not.toMatch(/plainText\(html\)\.slice/);
    expect(core).not.toMatch(/excerptOf\(plainText\(html\)\)/);
    expect((core.match(/messageBrief\(html, /g) || []).length).toBe(3);
    expect(read('../_shared/mail.ts')).toMatch(/excerptOf\(lead \? `\$\{lead\}\\n\$\{body\}` : body\)/);
  });
});

describe('H17 مرجع «ينتظرك»', () => {
  it('كل بريد يحمل actionUntil يحمل noteRef، وsendMail يرفض غيره', () => {
    const files = readdirSync(api).filter((f) => f.endsWith('.ts') && !f.endsWith('_test.ts') && f !== 'core.ts');
    for (const f of files) {
      for (const l of read(f).split('\n').filter((x) => /actionUntil: /.test(x) && !/^\s*\/\//.test(x))) expect(l, f).toMatch(/noteRef|\bref: `[a-z0-9-]+:/);   // notify مباشرة (mail: false) مرجعه ref
    }
    expect(read('core.ts')).toMatch(/if \(actionUntil && !noteRef\) throw new Error\(ACTION_NEEDS_REF\)/);
  });
  it('notifyGate يلزمه النموذج، ووثيقة المبادرة يغلقها قرار المراجعة بمرجعها', () => {
    const g = read('model-digest.ts');
    expect(g).toMatch(/notifyGate\(p: any, title: string, modelId: string, subId: string \| null = null\)/);
    // المرجع من gateNoteRef وحده: بريد التسليم وإعادة الإشعار بعد تعيين مستشار (المرحلة ج2) بالصيغة نفسها التي يغلقها القرار
    expect(g).toMatch(/gateNoteRef = \(participantId: string, modelId: string\) => `model:\$\{participantId\}:\$\{modelId\}`/);
    expect(g).toMatch(/noteRef: gateNoteRef\(p\.id, modelId\)/);
    const c = read('capstone.ts');
    // الرابع: طلب تحديث الجوهر بعد الاعتماد (المرحلة 4)، ويُغلق بقرار المستشار فيه اعتمادًا أو إبقاءً
    expect((c.match(/noteRef: capstoneNoteRef\(p\.id\)/g) || []).length).toBe(4);
    expect((c.match(/await resolveNotes\(capstoneNoteRef\(p\.id\)\)/g) || []).length).toBe(4);
    expect(read('admin.ts')).toMatch(/resolveNotes\(`model:\$\{s\.participant_id\}:\$\{s\.model_id\}`\)/);
  });
  it('كل عنصر «ينتظرك» له رابط إنجاز في صندوق الخبير', () => {
    for (const ref of ['offer:1', 'peer:1', 'f360:1', 'model:p:m', 'rater-confirm:1', 'capstone:p']) expect(xpActionAnchor(ref), ref).toBeTruthy();
  });
  it('ترحيل التنظيف بنسخة احتياطية وسطر استرجاع ومسجل', () => {
    const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261130150000_leaders_notification_cleanup.sql'), 'utf8');
    expect(sql).toMatch(/-- restore: update leaders\.participant_notifications/);
    expect(sql).toMatch(/create table if not exists leaders\.backup_20261130_notification_cleanup/);
    expect(read('migrations.js')).toMatch(/'20261130150000_leaders_notification_cleanup'/);
  });
});
