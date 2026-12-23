import { describe, it, expect } from 'vitest';
import { diffSnapshots, formatDiff } from '../db/snapshot-diff.mjs';

const base = `-- head\n-- as-of migration: 20261201000000_a\n\ncreate table if not exists leaders.x (\n  id int\n);\n\nrevoke all on function public.f() from public, anon, authenticated, service_role;\ngrant execute on function public.f() to service_role;\n`;

describe('مقارن اللقطة (OPS-04)', () => {
  it('لا فرق إذا اختلف سطر as-of وحده', () => {
    const d = diffSnapshots(base, base.replace('20261201000000_a', '20261205000000_b'));
    expect(d.onlyCommitted).toEqual([]);
    expect(d.onlyLive).toEqual([]);
  });
  it('انحراف معروف: منحة دالة تغيّرت في الحية فيسمّي الكتلة من الطرفين', () => {
    const live = base.replace('to service_role;', 'to anon, authenticated, service_role;');
    const d = diffSnapshots(base, live);
    expect(d.onlyCommitted).toHaveLength(1);
    expect(d.onlyLive).toHaveLength(1);
    const txt = formatDiff(d);
    expect(txt).toContain('revoke all on function public.f()');
    expect(txt).toContain('في الحية وحدها');
    // سطر المنحة نفسه في السجل، لا اسم الكتلة وحده، فتُعتمد قيمة الحية دون تشغيل بالرمز
    expect(txt).toContain('grant execute on function public.f() to anon, authenticated, service_role;');
    expect(txt).toContain('grant execute on function public.f() to service_role;');
  });
  it('جدول أُضيف يدويًا في الحية يظهر وحده', () => {
    const d = diffSnapshots(base, `${base}\ncreate table if not exists public.manual (id int);\n`);
    expect(d.onlyCommitted).toEqual([]);
    expect(d.onlyLive[0]).toContain('public.manual');
  });
  it('جسم دالة غيّر في الحية لا يُطبع في السجل العلني: أول سطر وحده', () => {
    const fnA = "CREATE OR REPLACE FUNCTION public.hook()\n RETURNS void\n LANGUAGE sql\nAS $function$ select 1 $function$;";
    const fnB = "CREATE OR REPLACE FUNCTION public.hook()\n RETURNS void\n LANGUAGE sql\nAS $function$ select net.http_post('https://x', headers => '{\"Authorization\": \"Bearer SECRET123\"}') $function$;";
    const txt = formatDiff(diffSnapshots(`${base}\n${fnA}\n`, `${base}\n${fnB}\n`));
    expect(txt).toContain('CREATE OR REPLACE FUNCTION public.hook()');
    expect(txt).not.toContain('SECRET123');
    expect(txt).not.toContain('RETURNS void');
  });
  it('كتلة منح جدول بصلاحية عمود تُطبع بأسطرها كلها (planner_projects في الفحص الليلي 47918764214)', () => {
    const t = (to) => `revoke all on table public.p from public, anon, authenticated, service_role;\n${to}`;
    const txt = formatDiff(diffSnapshots(`${base}\n${t('grant select, update on table public.p to authenticated;')}\n`,
      `${base}\n${t('grant select on table public.p to authenticated;\ngrant update (id, name) on table public.p to authenticated;')}\n`));
    expect(txt).toContain('grant update (id, name) on table public.p to authenticated;');
    expect(txt).toContain('grant select, update on table public.p to authenticated;');
  });
  it('جسم دالة فيه أسطر فارغة كتلة واحدة: لا يُطبع سطر منه ولو كان الفرق بعد سطر فارغ', () => {
    const fn = (x) => `CREATE OR REPLACE FUNCTION public.hook()\n RETURNS void\n LANGUAGE plpgsql\nAS $function$\nbegin\n\n  ${x}\n\nend $function$\n;`;
    const d = diffSnapshots(`${base}\n${fn('a')}\n`, `${base}\n${fn('SECRET123')}\n`);
    expect([d.onlyCommitted.length, d.onlyLive.length]).toEqual([1, 1]);
    expect(formatDiff(d)).not.toContain('SECRET123');
  });
  it('السياسة والمفتاح الخارجي باسميهما لا بـ do $$ begin', () => {
    const p = 'do $$ begin\n  create policy "x" on public.t as PERMISSIVE for SELECT to anon using (a = 1);\nexception when duplicate_object then null; end $$;';
    const txt = formatDiff(diffSnapshots(base, `${base}\n${p}\n`));
    expect(txt).toContain('create policy "x" on public.t as PERMISSIVE for SELECT to anon');
    expect(txt).not.toContain('a = 1');
  });
});
