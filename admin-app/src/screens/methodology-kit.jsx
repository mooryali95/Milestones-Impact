// ════════════════════════════════════════════════════════════════
// ما تشترك فيه شاشات المنهجية: الحفظ والحذف، ونافذة التحرير، والصف المنقول بلوحة المفاتيح وموضعه بعد إعادة التحميل
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import Form from '../Form.jsx';
import { moveKeys, useUI } from '../ui.jsx';
import { takeSpot } from '../review-queue.js';

export const save = (entity, base) => (row) => L('admin.save', { entity, row: { ...base, ...row } });
export const del = (entity, id) => () => L('admin.delete', { entity, id });

// نافذة التحرير المشتركة: edit({ title, fields, values, onSave, onDelete? })
export function useEditor(reload) {
  const { toast } = useUI();
  const [form, setForm] = useState(null);
  // saved: true يعيد التحميل، و'silent' يغلق بلا إعادة تحميل (النقل يحدّث مرحلتيه وحدهما)، و{ nextForm } يفتح النموذج التالي
  const node = form && (
    <Form key={form.title} {...form} onClose={(saved) => {
      if (saved?.nextForm) { setForm(saved.nextForm); return; }
      setForm(null);
      if (saved === true) { toast('تم الحفظ'); reload(); }
    }} />
  );
  return [setForm, node];
}

export const SPOT_SCOPE = 'methodology';
let spotDir = 0;
export const markDir = (dir) => { spotDir = dir; };
// صف قابل للنقل بلوحة المفاتيح: يملك keysRef الذي يربطه Move، وdata-mt-row لاستعادة التركيز بعد إعادة التحميل
export function KeyRow({ as: Tag = 'li', rowId, children, ...rest }) {
  const keys = useRef(null);
  return <Tag data-mt-row={rowId} onKeyDown={moveKeys(keys)} {...rest}>{children(keys)}</Tag>;
}
// بعد إعادة التحميل: يعود التمرير إلى موضعه، والتركيز إلى زر الاتجاه نفسه في صف ما نُقل
export function useSpot(dep) {
  useEffect(() => {
    const s = takeSpot(SPOT_SCOPE);
    if (!s) return;
    window.scrollTo?.({ top: s.y });
    const row = s.id && [...document.querySelectorAll('[data-mt-row]')].find((e) => e.dataset.mtRow === s.id);
    if (row && !row.contains(document.activeElement)) {
      const btns = row.querySelectorAll(':scope .la-move-btn');
      // وضع البناء في الرحلة بلا أسهم ظاهرة: يعود التركيز إلى زر «⋯» في الصف نفسه
      if (!btns.length) { row.querySelector('.pf-more-btn')?.focus({ preventScroll: true }); spotDir = 0; return; }
      const btn = btns[spotDir > 0 ? 1 : 0];
      (btn && btn.getAttribute('aria-disabled') !== 'true' ? btn : btns[0])?.focus({ preventScroll: true });
    }
    spotDir = 0;
  }, [dep]);
}
