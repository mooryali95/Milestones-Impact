// ════════════════════════════════════════════════════════════════
// صفحات الأدوات على الخادم (تصور استقبال الأدوات v2، T2): الفعل tools.get
// ════════════════════════════════════════════════════════════════
// الحراس بالترتيب: العلم features.tools (الحارس المركزي في index.ts)، ثم مفتاح الرؤية للطريق (من الحقل أو من الكتاب)،
// ثم أن تكون الأداة منشورة، ثم مستوى المشارك ونطاقه. لا يُسجَّل فتح الأداة ولا يُجمع عنه شيء (الحد الأدنى في البيانات).
import { db, Fail, must } from './core.ts';
import { approvedLevels } from './participant.ts';
import { visibilityOfParticipant } from './visibility.ts';
import { features } from './features.ts';

type Body = Record<string, any>;
import { latestPublished, publishedCount, TOOL_ID_RE, TOOL_VIA, toolsIndexOf, toolView, TOOLS_NONE_PUBLISHED_AR, VIA_KEY } from './tools.js';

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

// فهرس ما يراه المشارك من الأدوات، بلا متن (T3): به يظهر زر «التفصيل في الكتاب» في الحقل. العلم المطفأ يُجاب بقائمة فارغة
// (features.js SOFT)، ومفتاح الحقل المحجوب كذلك، فلا زر يقود إلى رفض
export async function toolsIndex(p: any) {
  const vis = await visibilityOfParticipant(p.id).catch(() => null);
  if (!vis || vis.par_tools_field !== true) return { success: true, tools: [] };
  const { data, error } = await db.from('tool_pages').select('tool_id, version, meta, published').eq('published', true);
  if (error) return { success: true, tools: [] };
  const levels = await approvedLevels(p);
  return { success: true, tools: toolsIndexOf(data || [], levels, p.work_scope || null) };
}

// ملحق الأدوات في الكتاب (T4): لمن فُعّل لدفعته par_tools_book والعلم ظاهر، وإلا قائمة فارغة فلا يظهر الملحق.
// في الفهرس بلا متن، وفي النسخة الشخصية PDF بالمتن مرشّحًا بمستواه (withBody). levels من الكتاب نفسه (approvedLevels)
export async function bookTools(p: any, levels: Record<string, string>, withBody = false) {
  if (!(await features()).tools) return [];
  const vis = await visibilityOfParticipant(p.id).catch(() => null);
  if (!vis || vis.par_tools_book !== true) return [];
  const { data, error } = await db.from('tool_pages').select(withBody ? 'tool_id, version, meta, body, published' : 'tool_id, version, meta, published').eq('published', true);
  if (error) return [];
  if (!withBody) return toolsIndexOf(data || [], levels, p.work_scope || null);
  return [...latestPublished(data || []).values()].map((r) => toolView(r, levels, p.work_scope || null)).filter(Boolean)
    .map((t: any) => ({ id: t.id, dimension: t.dimension, title: t.title, md: t.md }));
}

// تفعيل العلم من الإعدادات العامة: يُرفض ما دام عدد الأدوات المنشورة صفرًا (settings.ts adminSave)
export async function requireToolsPublished() {
  const { data, error } = await db.from('tool_pages').select('tool_id, version, meta, published').eq('published', true);
  if (error || !publishedCount(data || [])) throw new Fail(TOOLS_NONE_PUBLISHED_AR, 409, 'tools_none_published');
}
