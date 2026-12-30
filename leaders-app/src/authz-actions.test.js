// تدقيق الإنتاج، البند 4.4 (2026-11-10): كل فعل في leaders-api يتحقق من الدور على الخادم.
// يقرأ خريطة الأفعال في index.ts ويتحقق آليًا، فأي فعل كتابة جديد ينسى فحص صلاحيته يُسقط الاختبارات.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEADERS_ADMIN_LOGGED_READS, LEADERS_ADMIN_READS } from '../../supabase/functions/_shared/action-kinds.js';

const root = join(__dirname, '../..');
const fn = (p) => readFileSync(join(root, 'supabase/functions/leaders-api', p), 'utf8');
const index = fn('index.ts');
const modules = Object.fromEntries([...index.matchAll(/import \* as (\w+) from '\.\/([\w.-]+)';/g)].map((m) => [m[1], m[2]]));
// خريطة فعل باسمها: الأسطر بين «const <اسم>: Record» وإغلاقها
function mapOf(name) {
  const start = index.indexOf(`const ${name}: Record`);
  const end = index.indexOf('\n};', start);
  return [...index.slice(start, end).matchAll(/^\s*'([a-z0-9.-]+)':(.*)$/gm)].map((m) => ({ key: m[1], impl: m[2] }));
}
// جسم دالة مُصدَّرة في وحدتها (أول 1500 حرف)
function bodyOf(impl) {
  const m = impl.match(/(\w+)\.(\w+)\b/);
  if (!m || !modules[m[1]]) return null;
  const src = fn(modules[m[1]]);
  const d = src.match(new RegExp(`export (?:async )?function ${m[2]}\\b[^{]*\\{`));
  return d ? src.slice(d.index + d[0].length, d.index + d[0].length + 1500) : null;
}
// أفعال الإدارة للقراءة وحدها: تُفتح لكل أدوار اللوحة بما فيها «عرض فقط». مصدرها الواحد _shared/action-kinds.js (تستعمله
// إعادة المحاولة في العميل أيضًا، ش9)
// والاطلاع المسجَّل قراءة هنا أيضًا (لا يُعاد تلقائيًا فقط)
const ADMIN_READS = new Set([...LEADERS_ADMIN_READS, ...LEADERS_ADMIN_LOGGED_READS].map((k) => k.replace('admin.', '')));

describe('4.4 صلاحيات الأدوار على الخادم', () => {
  it('لا فعل باسم واحد في خريطتين، فلا يُفتح فعل دور بجلسة دور آخر', () => {
    const seen = {};
    for (const m of ['open', 'participant', 'expert', 'coordinator', 'admin']) for (const { key } of mapOf(m)) (seen[key] ||= []).push(m);
    expect(Object.entries(seen).filter(([, v]) => v.length > 1)).toEqual([]);
  });
  it('كل فعل كتابة في الإدارة يفحص الصلاحية: بغلاف writer أو داخل دالته', () => {
    const gaps = [];
    for (const { key, impl } of mapOf('admin')) {
      if (/[Ww]riter/.test(impl) || ADMIN_READS.has(key.replace('admin.', ''))) continue;
      const body = bodyOf(impl);
      if (!body || !/requireWrite|requireSuper/.test(body)) gaps.push(key);
    }
    expect(gaps).toEqual([]);
  });
  it('كل فعل خبير يمس مشاركًا أو دفعة أو طلبًا محصور فيما أُسند إليه', () => {
    const scoped = /requireAdvisorOf|requireAdvisorCohort|requireEffectiveAdvisor|rootFor\(e,|hallSessionOf|requestFor|myParticipantIds|advisorOf|advisorCohorts|cohortsOf|assigned|e\.id|expert_id|mine\(|expertOwner\(e\)/;
    // مركز رسائل الخبير: صاحبه من جلسته (MS.expertOwner(e) يأخذ e.id وحده)
    // الكتاب الأم لا يمس مشاركًا ولا دفعة: يُحصر بعضوية لجنتي المحتوى والقياس (expertViewer ← bookAccess)
    const book = mapOf('expert').filter(({ key }) => key.startsWith('xp.book'));
    expect(book.length).toBe(3);
    for (const { key, impl } of book) expect(impl, key).toMatch(/MB\.expertViewer\(e\)/);
    // سؤال من الكتاب: rootFor يرده ما لم يكن صاحبه من مشاركيه الآن
    expect(fn('book-notes.ts')).toMatch(/async function rootFor\(e: any[\s\S]{0,700}myParticipantIds\(e\.id\)\)\.includes\(row\.participant_id\)\) throw/);
    // أجهزته: جلساته وحدها بمعرّفه من جلسته، والدالة تقصر كل قراءة وإنهاء على صاحبها
    for (const [k, f] of [['xp.sessions-list', "DS.doorSessions('expert', e.id, sid)"], ['xp.sessions-revoke', "DS.doorRevoke('expert', e.id, b, sid)"]]) expect(mapOf('expert').find(({ key }) => key === k)?.impl, k).toContain(f);
    expect(fn('door-sessions.ts').match(/\.eq\(d\.owner, ownerId\)/g)).toHaveLength(3);
    const gaps = mapOf('expert').filter(({ key }) => !key.startsWith('xp.sessions-')).filter(({ key, impl }) => !['xp.dashboard', 'xp.switch'].includes(key) && !key.startsWith('xp.book')).filter(({ impl }) => !scoped.test(bodyOf(impl) || impl) && !/MS\.(?:expertOwner|unreadCount\(MS\.expertOwner)\(e\)/.test(impl)).map(({ key }) => key);
    expect(gaps).toEqual([]);
  });
  it('كل جلسة تُستخرج من جدولها: المشارك والخبير والمنسق والإدارة', () => {
    for (const s of ['P.participantFromToken(b.token)', 'E.expertFromToken(b.token)', 'C.fromToken(b.token)', 'A.adminFromToken(b.token, b.quiet === true)']) expect(index, s).toContain(s);
  });
});
