// ════════════════════════════════════════════════════════════════
// «أرسل تنبيهًا» (تصور التنبيهات، المرحلة ب): القواعد التي تقرؤها اللوحة والخادم معًا
// ════════════════════════════════════════════════════════════════
export const BROADCAST_TITLE_MAX = 100;
export const BROADCAST_BODY_MAX = 500;   // دون مقتطف مركز الرسائل (excerptOf، 600) فيُقرأ النص هناك كاملًا
export const BROADCAST_MAX = 200;        // في الإرسال الواحد: يتسع له زمن الدالة

export const BROADCAST_AUDIENCE = Object.freeze({ people: 'أشخاص', cohort: 'دفعة', group: 'مجموعة', org: 'جهة' });
export const BROADCAST_CHANNEL = Object.freeze({
  both: { label: 'المنصة والبريد', hint: 'في مركز رسائله، ونسخة بالبريد.' },
  platform: { label: 'المنصة وحدها', hint: 'يراه حين يدخل، ولا يخرج بريد.' },
  email: { label: 'البريد وحده', hint: 'بريد بلا أثر في مركز رسائله.' },
});
// وجهات الزر داخل منصة المشارك وحدها: لا رابط يُكتب باليد. القسم غير المتاح لصاحبه يقع على رحلته (deeplink.js)
export const BROADCAST_TARGET = Object.freeze({
  home: { label: 'رحلته', button: 'افتح رحلتي', tab: null },
  profile: { label: 'ملفه', button: 'افتح ملفي', tab: 'profile' },
  handbook: { label: 'الكتاب', button: 'افتح الكتاب', tab: 'handbook' },
  capstone: { label: 'وثيقة المبادرة', button: 'افتح وثيقة مبادرتي', tab: 'capstone' },
  messages: { label: 'مركز رسائله', button: 'افتح رسائلي', tab: 'messages' },
});
export const BROADCAST_RESULT = Object.freeze({
  sent: 'خرج بريده', queued: 'بريده ينتظر الحصة', platform: 'في المنصة', muted: 'أوقف هذا البريد', bounced: 'بريده مرتد: في المنصة وحدها', capped: 'بلغ حد يومه: في المنصة وحدها', failed: 'تعذّر',
});
export const BROADCAST_SKIP = Object.freeze({
  inactive: 'موقوف أو منسحب', test: 'حساب اختبار', merged: 'مدموج في حساب آخر', no_email: 'بلا بريد', muted: 'أوقف بريد «تحديثات رحلتك»',
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const has = (o, k) => Object.hasOwn(o, String(k ?? ''));

/** الجمهور من جسم الطلب: { kind, id, ids } أو { error }. unread_of: من لم يقرأ تنبيهًا سابقًا، والخادم وحده يعرفهم */
export function cleanAudience(v) {
  const kind = String(v?.kind || '');
  if (!has(BROADCAST_AUDIENCE, kind)) return { error: 'اختر لمن يُرسل التنبيه' };
  if (kind === 'people' && v.unread_of) return UUID.test(String(v.unread_of)) ? { kind, id: null, ids: [], unread_of: String(v.unread_of) } : { error: 'التنبيه السابق غير معروف' };
  if (kind !== 'people') return UUID.test(String(v.id || '')) ? { kind, id: String(v.id), ids: [] } : { error: `اختر ال${BROADCAST_AUDIENCE[kind]}` };
  const ids = [...new Set((Array.isArray(v.ids) ? v.ids : []).map(String).filter((x) => UUID.test(x)))];
  if (!ids.length) return { error: 'اختر شخصًا واحدًا على الأقل' };
  return ids.length > BROADCAST_MAX ? { error: `الحد ${BROADCAST_MAX} مستلم في الإرسال الواحد` } : { kind, id: null, ids };
}

/** النص والقناة والزر: { title, body, channel, target } أو { error } */
export function cleanMessageDraft(b) {
  const title = String(b?.title || '').replace(/\s+/g, ' ').trim();
  const body = String(b?.body || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!has(BROADCAST_CHANNEL, b?.channel)) return { error: 'اختر قناة الإرسال' };
  if (!title) return { error: 'اكتب عنوان التنبيه' };
  if (title.length > BROADCAST_TITLE_MAX) return { error: `العنوان أطول من ${BROADCAST_TITLE_MAX} حرف` };
  if (!body) return { error: 'اكتب نص التنبيه' };
  if (body.length > BROADCAST_BODY_MAX) return { error: `النص أطول من ${BROADCAST_BODY_MAX} حرف` };
  if (b.target && !has(BROADCAST_TARGET, b.target)) return { error: 'وجهة الزر غير معروفة' };
  return { title, body, channel: b.channel, target: b.target || null };
}

/** سبب استثناء مستلم، أو null. من اختير بالاسم يصله ولو كان حساب اختبار: به تُجرَّب الرسالة */
export function skipReason(p, { kind, channel, muted = false }) {
  if (p.merged_into) return 'merged';
  if (['suspended', 'withdrawn'].includes(p.status)) return 'inactive';
  if (p.is_test && kind !== 'people') return 'test';
  if (!p.email) return 'no_email';
  return channel === 'email' && muted ? 'muted' : null;
}

/** أعداد السجل من نتائج مستلميه، وما بقي بلا نتيجة pending */
export function tallyResults(rows = []) {
  const out = { sent: 0, queued: 0, platform: 0, muted: 0, bounced: 0, capped: 0, failed: 0, pending: 0 };
  for (const r of rows) out[r.result && has(out, r.result) ? r.result : 'pending']++;
  return out;
}
