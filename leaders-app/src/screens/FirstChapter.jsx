// ════════════════════════════════════════════════════════════════
// «ابدأ بالفصل الأول» أثناء انتظار اعتماد المسار (تصور المرحلة 2، 2.5)
// ════════════════════════════════════════════════════════════════
// الفصل الأول المشترك بين المسارات بنصه المشترك وحده (handbook.preview على الخادم)، قراءة فقط: لا اختبار ولا قراءة
// محتسبة ولا إتمام، فلا يدخل شيء في عدّ المسار قبل تثبيته. الكتاب كاملًا بأبواب المسار يُفتح بعد الاعتماد.
import React, { Suspense, useState } from 'react';
import { lazyRetry } from '../../../shared/ui/lazy-retry.js';
import { call } from '../api.js';

const FirstPage = lazyRetry(() => import('./FirstPage.jsx'));   // محلل الكتاب وخطوطه مع أول فتح للفصل، لا مع «رحلتي»

export default function FirstChapter() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    const r = await call('handbook.preview').catch(() => null);
    setBusy(false);
    setData(r?.success ? r : { success: false, message: r?.message || 'تعذّر فتح الفصل الآن، حاول بعد قليل' });
  };
  return (
    <div className="banner mist j-first-chapter">
      <div className="grow stack" style={{ gap: 8 }}>
        <b>ابدأ بالفصل الأول</b>
        {!data?.success && <p className="small">فصل مشترك بين المسارات تقرؤه الآن. يُفتح كتابك كاملًا بأبواب مسارك بعد اعتماده.</p>}
        {data && !data.success && <div className="alert err" role="alert">{data.message}</div>}
        {!data?.success && <div className="row"><button type="button" className="btn gold sm" disabled={busy} onClick={open}>{busy ? 'لحظة…' : 'اقرأ الفصل الأول'}</button></div>}
        {data?.success && <Suspense fallback={<p className="small" role="status">لحظة…</p>}><FirstPage chapter={data.chapter} /></Suspense>}
      </div>
    </div>
  );
}
