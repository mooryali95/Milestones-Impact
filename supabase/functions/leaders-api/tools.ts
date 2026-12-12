// ════════════════════════════════════════════════════════════════
// صفحات الأدوات على الخادم (تصور استقبال الأدوات v2، T2): الفعل tools.get
// ════════════════════════════════════════════════════════════════
// الحراس بالترتيب: العلم features.tools (الحارس المركزي في index.ts)، ثم مفتاح الرؤية للطريق (من الحقل أو من الكتاب)،
// ثم أن تكون الأداة منشورة، ثم مستوى المشارك ونطاقه. لا يُسجَّل فتح الأداة ولا يُجمع عنه شيء (الحد الأدنى في البيانات).
import { db, Fail, must } from './core.ts';
import { approvedLevels } from './participant.ts';
import { visibilityOfParticipant } from './visibility.ts';

type Body = Record<string, any>;
import { latestPublished, publishedCount, TOOL_ID_RE, TOOL_VIA, toolView, TOOLS_NONE_PUBLISHED_AR, VIA_KEY } from './tools.js';

const NOT_YOURS = 'هذه الأداة غير متاحة لك الآن.';

export async function toolsGet(p: any, b: Body) {
  const id = String(b.tool_id || '');
  const via = String(b.via || 'field');
  if (!TOOL_ID_RE.test(id) || !TOOL_VIA.includes(via)) throw new Fail('طلب غير صالح', 400, 'invalid');
  const vis = await visibilityOfParticipant(p.id).catch(() => null);
  if (!vis || vis[(VIA_KEY as Record<string, string>)[via]] !== true) throw new Fail(NOT_YOURS, 404, 'tools_hidden');
  const rows = must(await db.from('tool_pages').select('tool_id, version, meta, body, published').eq('tool_id', id)) as any[] ?? [];
  const row = latestPublished(rows).get(id);
  if (!row) throw new Fail(NOT_YOURS, 404, 'not_published');
  const levels = await approvedLevels(p);
  const tool = toolView(row, levels, p.work_scope || null);
  if (!tool) throw new Fail(NOT_YOURS, 404, 'not_yours');
  return { success: true, tool, watermark: `${p.full_name} · ${p.email}` };
}

// تفعيل العلم من الإعدادات العامة: يُرفض ما دام عدد الأدوات المنشورة صفرًا (settings.ts adminSave)
export async function requireToolsPublished() {
  const { data, error } = await db.from('tool_pages').select('tool_id, version, meta, published').eq('published', true);
  if (error || !publishedCount(data || [])) throw new Fail(TOOLS_NONE_PUBLISHED_AR, 409, 'tools_none_published');
}
