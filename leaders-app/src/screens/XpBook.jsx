// الكتاب الأم في بوابة الخبير لأعضاء اللجان: بيانات القارئ المشترك وصلاحياته (MasterBook.jsx) بقارئ الكتاب المفتوح نفسه (OpenBook.jsx).
// بلا ui.Head: رأسه رأس الكتاب وطريق العودة، لا ترويسة اللوحة
import React, { useMemo } from 'react';
import MasterBook from '../../../shared/master-book/MasterBook.jsx';
import OpenBook from '../../../shared/master-book/OpenBook.jsx';
import { xpCall } from '../api.js';

const API = {
  get: () => xpCall('xp.book'),
  add: (b) => xpCall('xp.book-comment', b),
  del: (id) => xpCall('xp.book-comment-delete', { id }),
  status: () => Promise.resolve({ success: false, message: 'حسم التعليقات للإدارة' }),
};

export default function XpBook({ onClose, back }) {
  const ui = useMemo(() => ({ Book: OpenBook, back }), [back]);
  return <MasterBook api={API} place="expert" ui={ui} onClose={onClose} />;
}
