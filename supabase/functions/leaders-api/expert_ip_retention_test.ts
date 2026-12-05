// عنوان طلب الانضمام للخبراء (تدقيق 2026-12-05، الحد الأدنى في الخصوصية): كان يُحفظ بلا حد ولا يمسه التنظيف الدوري،
// وحاجته حد الطلبات في الساعة وحده. التنظيف يصفّره بعد يوم ويبقى الطلب وما حداه، والحديث يبقى ليعمل الحد
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

const S = await import('./system.ts');
const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();

Deno.test('التنظيف الدوري يصفّر عنوان طلب الخبير بعد يوم، ويبقي الحديث والطلب نفسه', async () => {
  const f = installFake({ experts: [
    { id: 'old', email: 'o@x.sa', status: 'applied', applied_ip: '203.0.113.5', created_at: ago(25) },
    { id: 'new', email: 'n@x.sa', status: 'applied', applied_ip: '203.0.113.6', created_at: ago(1) },
    { id: 'inv', email: 'i@x.sa', status: 'active', applied_ip: null, created_at: ago(900) },
  ] });
  try {
    const out: any = await S.purge();
    assertEquals(out.experts_applied_ip, 1);
    assertEquals(f.tables.experts.map((e: any) => [e.id, e.applied_ip, e.status]), [['old', null, 'applied'], ['new', '203.0.113.6', 'applied'], ['inv', null, 'active']]);
  } finally { f.restore(); }
});
