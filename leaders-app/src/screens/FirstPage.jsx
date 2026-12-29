// الفصل الأول المشترك بورق الكتاب ومحلله (FirstChapter.jsx يحمّلها عند فتحه): قراءة فقط، لا علامة ولا موضع ولا إتمام
import React from 'react';
import { chapterImage, mdHtml, partImage } from '../../../src/lib/brand/book.js';
import { DEFAULT_PREFS } from '../../../shared/master-book/reader.js';
import BookText from './BookText.jsx';

export default function FirstPage({ chapter }) {
  return (
    <div className="page book br br-first">
      <BookText id={chapter.id} label={chapter.title} html={mdHtml(chapter.md)} keys={[]} prefs={DEFAULT_PREFS} spread={false} watermark=""
        opening={<header className="br-op" style={{ backgroundImage: `url("${chapterImage(chapter.id) || partImage(chapter.dimension)}")` }}><small>قراءة فقط</small><h2>{chapter.title}</h2></header>} />
    </div>
  );
}
