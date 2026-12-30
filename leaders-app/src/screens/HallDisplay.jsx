// ════════════════════════════════════════════════════════════════
// شاشة العرض المستقلة (/x/s/<الدفعة>): ما يراه الحضور وحده، على الحاسوب الموصول بالشاشة
// ════════════════════════════════════════════════════════════════
// نافذة بلا رأس ولا أزرار تحكم: الخبير يقود من جواله (HallRoom.jsx) وهذه تتبعه كل ثانيتين. ترسم publicView وحده، فلا أحكام أفراد
// ولا توزيع قبل الكشف. يفتحها خبير الدفعة نفسه بدخوله على ذلك الحاسوب.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../hall-room.css';
import HallView from '../../../shared/hall/HallView.jsx';
import { useHall } from '../../../shared/hall/useHall.js';
import { timerLabel } from '../../../shared/hall/HallTimer.jsx';
import { publicView } from '../../../supabase/functions/leaders-api/hall.js';
import { HALL_ROOM_AR as T, hallTransient } from '../hall-room.js';
import { useAwake } from '../awake.js';

const SHOW_MS = 3000;
const IDLE_MS = 4000;
const NOOP = () => {};

export default function HallDisplay({ cohortId, call }) {
  const { v, left, lost } = useHall({ cohortId, call, toast: NOOP, idle: IDLE_MS });
  const [bar, setBar] = useState(true);
  const [full, setFull] = useState(false);
  const had = useRef(false);
  if (v?.session) had.current = true;
  useAwake(true);
  useEffect(() => { const t = document.title; document.title = T.screen; return () => { document.title = t; }; }, []);
  // زر «ملء الشاشة» والمؤشر يختفيان بعد ثلاث ثوانٍ بلا حركة، ويعودان بها
  const timer = useRef(0);
  const wake = useCallback(() => { setBar(true); clearTimeout(timer.current); timer.current = setTimeout(() => setBar(false), SHOW_MS); }, []);
  useEffect(() => { wake(); return () => clearTimeout(timer.current); }, [wake]);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  // انقطاع عابر يبقي آخر مشهد. وما عداه (انتهى الدخول، أو ليست دفعته) يُقال ومعه باب البوابة، ولا يبقى مشهد قديم على الشاشة
  const failed = lost && (!v || !hallTransient(lost.code));
  return (
    <main className={`hd${bar || !v || failed ? '' : ' is-still'}`} onPointerMove={wake} onPointerDown={wake} onKeyDown={wake}>
      {v?.session && !failed ? <HallView view={publicView(v)} timer={timerLabel(left)} />
        : <p className="hd-say" role={failed ? 'alert' : 'status'}>{failed ? lost.message : had.current ? T.over : T.soon}</p>}
      {lost && !failed && <p className="hd-lost" role="status">{T.lost}</p>}
      <div className="hd-bar">
        {failed && <a href="/x?view=sessions">{T.portal}</a>}
        {!full && document.documentElement.requestFullscreen && <button type="button" onClick={() => document.documentElement.requestFullscreen().catch(NOOP)}>{T.full}</button>}
      </div>
    </main>
  );
}
