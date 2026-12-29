// تفضيلات القارئ وموضعه وعلاماته على جهاز صاحبها وحده، بمفتاح لكل قارئ (reader.js): كتاب المشارك ومكتبته، ومكتبة الخبير.
// والكتاب الأم (MasterBook.jsx) يحفظ بالمفتاح نفسه، فشكل النص الذي يختاره الخبير واحد فيه وفي مكتبته.
import { useCallback, useMemo, useState } from 'react';
import { cleanPrefs, readerKey } from '../../shared/master-book/reader.js';
import { localPref } from './local-store.js';

/** @param {string} kind @param {string} id @returns {[any, (patch: any) => void]} */
export function useBookPrefs(kind, id) {
  const shelf = useMemo(() => localPref(readerKey({ kind, email: id })), [kind, id]);
  const [prefs, setPrefs] = useState(() => cleanPrefs(shelf.get()));
  const keep = useCallback((patch) => setPrefs((p) => { const n = cleanPrefs({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) }); shelf.set(n); return n; }), [shelf]);
  return [prefs, keep];
}
