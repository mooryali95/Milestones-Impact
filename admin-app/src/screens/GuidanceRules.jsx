// H4: توجيهات المالك للمساعد، تُضاف إلى قواعده الثابتة ولا تلغيها. كل حفظ يغيّر بصمة التقييم فيُسقط نجاحه
import React, { useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useLeaveGuard } from '../leave-guard.js';

// المفتاح والتوجيهات الإضافية محررهما هنا وحده. المالك الذي ليس مديرًا عامًا يحفظهما بمسار الإعدادات العامة كما كان، بالصلاحية نفسها في الخادم
export const saveGuidance = (d, action, body, values) => (d.can_write ? L(action, body) : L('admin.settings-save', { group: 'guidance', values }));

export function RulesEditor({ d, canWrite, onSaved, draft, onDirty, onClose }) {
  const { toast, confirm } = useUI();
  const [text, setText] = useState(d.settings.extra_rules || '');
  // المحفوظ يتقدم مع الحفظ الناجح، فلا يُسأل من غادر قبل عودة اللوحة
  const [kept, setKept] = useState(text);
  useEffect(() => { setKept(d.settings.extra_rules || ''); }, [d.settings.extra_rules]);
  // سطر مقترح من «مراجعة الأسبوع» يُلحق بالنص ولا يُحفظ حتى يحفظه المالك
  useEffect(() => {
    if (!draft?.line) return;
    setText((t) => (t.includes(draft.line) ? t : `${t.trim() ? `${t.trimEnd()}\n` : ''}${draft.line}`));
    document.getElementById('gd-rules-h')?.scrollIntoView({ block: 'center' });
  }, [draft]);
  const [busy, setBusy] = useState(false);
  const dirty = text.trim() !== kept.trim();
  useEffect(() => { onDirty?.(dirty); }, [dirty]); // eslint-disable-line
  useLeaveGuard(dirty, confirm, 'في توجيهات المساعد');
  const save = async () => {
    setBusy(true);
    const r = await saveGuidance(d, 'admin.guide-rules', { extra_rules: text }, { extra_rules: text });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    setKept(text);
    toast('حُفظت التوجيهات. شغّل تقييم الدقة من جديد قبل الإطلاق');
    onSaved();
  };
  return (
    <section className="gx-rules" aria-labelledby="gd-rules-h">
      <h2 id="gd-rules-h">توجيهات إضافية للمساعد</h2>
      <p className="stg-m">تُضاف إلى قواعده الثابتة ولا تلغيها: مصطلح يلتزمه، أو خطأ تكرر في المحادثات. كل تعديل يُسقط نجاح تقييم الدقة حتى يُشغَّل من جديد.</p>
      <textarea rows={8} maxLength={3000} value={text} disabled={!canWrite} aria-labelledby="gd-rules-h" onChange={(e) => setText(e.target.value)} />
      <p className="gx-count"><bdi dir="ltr">{text.length} / 3000</bdi>{dirty && <span>تعديلات لم تُحفظ</span>}</p>
      <div className="stg-line-acts">
        {canWrite && <button type="button" className="stg-act" disabled={busy || !dirty} onClick={save}>{busy ? 'لحظة…' : 'احفظ التوجيهات'}</button>}
        {onClose && <button type="button" className="stg-act quiet" onClick={onClose}>أغلق</button>}
      </div>
    </section>
  );
}
