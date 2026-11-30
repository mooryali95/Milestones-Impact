// سبب تعذّر النموذج للمدير وحده: النوع ورسالة الواجهة مختصرة بلا أي مفتاح، وتلميح عربي بما يُفعل.
// لا يصل شيء من هذا إلى المشارك (رسالته ERROR_AR المحايدة كما هي)، ولا إلى السجل نص سؤال ولا رد.
const KEYISH = [/sk-ant-[A-Za-z0-9_-]+/g, /Bearer\s+[A-Za-z0-9._~+/=-]+/gi, /\b(x-api-key|api[_-]?key)\s*[:=]\s*\S+/gi];
export const redactKey = (s) => KEYISH.reduce((t, re) => t.replace(re, '[محجوب]'), String(s ?? ''));

export const CAUSE_MAX = 160;

// خطأ حزمة Anthropic: status، وجسم الواجهة في error ({ type: 'error', error: { type, message } })، أو الرسالة وحدها
export function modelCause(e) {
  const status = Number.isFinite(e?.status) ? e.status : null;
  const body = e?.error?.error || e?.error || null;
  const type = typeof body?.type === 'string' && body.type !== 'error' ? body.type : (typeof e?.type === 'string' ? e.type : null);
  let message = typeof body?.message === 'string' ? body.message : String(e?.message || '');
  // رسالة الحزمة تبدأ برقم الحالة ثم الجسم كاملًا: يُكتفى بالرسالة داخله
  const inner = /"message"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(message);
  if (inner && !body?.message) message = inner[1];
  message = redactKey(message.replace(/^\d{3}\s+/, '').replace(/\s+/g, ' ').trim());
  if (message.length > CAUSE_MAX) message = `${message.slice(0, CAUSE_MAX - 1)}…`;
  return { status, type, message, hint: causeHint({ status, type, message }) };
}

export function causeHint(c) {
  const m = String(c.message || '').toLowerCase();
  if (/credit balance|billing|insufficient (credit|fund)/.test(m)) return 'رصيد حساب Anthropic نفد، اشحنه من لوحة Anthropic ثم أعد التشغيل';
  if (c.type === 'authentication_error' || c.status === 401 || /invalid x-api-key|api key/.test(m)) return 'مفتاح النموذج غير صالح، حدّثه من إعدادات المساعد';
  if (c.type === 'not_found_error' || c.type === 'permission_error' || c.status === 404 || c.status === 403 || /model/.test(m) && /not found|access|not available|does not have/.test(m)) return 'النموذج غير متاح لهذا الحساب';
  const p = /\b(inference_geo|output_config(?:\.effort)?|effort|thinking(?:\.type)?|max_tokens|cache_control|[a-z_]+(?:\.[a-z_]+)*)\b[^.]*?\b(not supported|unsupported|extra inputs are not permitted|not permitted|is not allowed|unexpected|invalid)/i.exec(String(c.message || ''))
    || /\b(?:unsupported|unknown|unexpected) (?:parameter|field|argument)[:\s]+[`'"]?([a-z_.]+)/i.exec(String(c.message || ''));
  if (p) return `المعامل ${p[1]} غير مدعوم لهذا الحساب أو النموذج`;
  return null;
}

// السطر الذي يقرؤه المدير في نتيجة الحالة وفي فحص الاتصال
export function causeLine(c) {
  const head = `تعذّر النموذج${c.status ? ` (${c.status})` : ''}`;
  const detail = [c.type, c.message].filter(Boolean).join(': ');
  return `${head}${detail ? `: ${detail}` : ''}${c.hint ? `. ${c.hint}` : ''}`;
}
