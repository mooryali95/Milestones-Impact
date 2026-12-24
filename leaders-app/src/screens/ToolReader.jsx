// ════════════════════════════════════════════════════════════════
// صفحة الأداة من الحقل (تصور استقبال الأدوات v2، T3، اعتمده المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// تُقرأ بصفحة الكتاب نفسها (BookText.jsx) بالعلامة المائية التي يعيدها الخادم، وتُحجب عند فقدان التركيز كالكتاب.
// تهبط على مرساة البند المطلوب وتعلّمه، وفوقها من أي فصل جاءت وطريق العودة.
// الخادم يرشّح المتن بمستوى المشارك ويرفض ما لا يخصه (tools.ts)؛ هنا العرض وحده.
import React, { useEffect, useState } from 'react';
import { bookShelf, call } from '../api.js';
import { BookSkeleton, ErrorBox } from '../ui.jsx';
import { dimOf } from '../labels.js';
import { useBookProtection } from './Handbook.jsx';
import BookText from './BookText.jsx';
import { prepareToolMd } from '../tool-reader.js';
import { mdHtml, partImage } from '../../../src/lib/brand/book.js';
import { polish } from '../../../src/lib/brand/book-file.js';
import { bookSections } from '../../../supabase/functions/leaders-api/master-book.js';
import { cleanPrefs, readerKey } from '../../../shared/master-book/reader.js';

export default function ToolReader({ me, target, onReturn = null, onBack = null }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [shield, setShield] = useState(false);

  useEffect(() => {
    let live = true;
    call('tools.get', { tool_id: target.tool_id, via: target.via === 'book' ? 'book' : 'field' }).then((r) => {
      if (!live) return;
      if (!r.success) return setError(r.message || 'تعذّر فتح الأداة');
      const t = prepareToolMd(r.tool.md);
      setData({ tool: r.tool, watermark: r.watermark, anchors: t.anchors, html: polish(mdHtml(t.md)), keys: bookSections(t.md).filter((s) => s.title).map((s) => s.key) });
    }).catch(() => { if (live) setError('تعذّر فتح الأداة. تحقق من الاتصال وحاول مرة أخرى.'); });
    return () => { live = false; };
  }, [target.tool_id]);
  // شكل النص كما اختاره في كتابه (الحجم والورق والأسطر)
  const [prefs] = useState(() => cleanPrefs(bookShelf(readerKey({ kind: 'participant', email: me?.participant?.id })).get()));

  // حماية الكتاب نفسها (Handbook.jsx useBookProtection): الحجب، ومفاتيح التصوير والطباعة، والنسخ، وbody.protected
  useBookProtection(setShield);

  return (
    <div className="page book br br-r" data-tool-reader={target.tool_id}>
      <div className="br-seek" role="status" data-seek="tool">
        <div className="grow">
          {target.from ? <small>من فصل «{target.from}» في وثيقة مبادرتك</small> : target.via === 'book' && <small>ملحق الأدوات</small>}
          <b>{data ? `أداة: ${data.tool.title}` : 'صفحة الأداة'}</b>
        </div>
        {onReturn && <button type="button" className="br-lk br-gold" onClick={onReturn}>{target.from ? `عد إلى «${target.from}»` : target.via === 'book' ? 'عد إلى الكتاب' : 'عد'}</button>}
        {!onReturn && onBack && <button type="button" className="br-lk br-gold" onClick={onBack}>عد</button>}
      </div>
      {error && <div className="br-err"><ErrorBox message={error} /></div>}
      {!data && !error && <BookSkeleton />}
      {data && (
        <div className="br-bk br-open br-tool">
          <BookText id={data.tool.id || target.tool_id} label={data.tool.title} html={data.html} keys={data.keys} prefs={prefs} spread={false} shield={shield} watermark={data.watermark}
            seek={target.anchor ? data.anchors[target.anchor] : ''}
            opening={<header className="br-op" style={{ backgroundImage: `url("${partImage(data.tool.dimension)}")` }}><small>{dimOf(data.tool.dimension).title}</small><h1>{data.tool.title}</h1></header>} />
        </div>
      )}
    </div>
  );
}
