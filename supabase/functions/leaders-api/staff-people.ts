// دليل الفريق لمن راجع أو تدخّل أو اعتمد: الإدارة (admin_users ودورها) والخبراء، بلا بريد في الناتج (journey-who.js).
// وحدة صغيرة مشتركة بين ملف المشارك (admin.ts) ومسار المبادرة (capstone.ts) فلا يتكرر الاستعلام ولا تنشأ حلقة استيراد.
import { db, publicDb } from './core.ts';
import { staffDirectory } from './journey-who.js';

// journey-guard: اسم من راجع وصفته للعرض في ملف المشارك ومسار المبادرة وحدهما، لا ترشيح فيه ولا صلاحية
export async function staffPeople(emails: string[]) {
  if (!emails.length) return staffDirectory();
  const safe = (q: any) => q.then((r: any) => r.data || [], () => []);
  const [admins, experts] = await Promise.all([
    safe(publicDb.from('admin_users').select('email, name, role_id').in('email', emails)),
    safe(db.from('experts').select('email, full_name, roles').in('email', emails)),
  ]);
  const roleIds = [...new Set((admins as any[]).map((x) => x.role_id).filter(Boolean))];
  const roles = roleIds.length ? await safe(publicDb.from('admin_roles').select('id, name_ar').in('id', roleIds)) : [];
  return staffDirectory({ admins, roles, experts });
}
