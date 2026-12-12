// اقتراح موضوع المبادرة فوق حقل العنوان في الميثاق (eco-topic.js). يظهر والحقل مفتوح للتعديل وحده، ولا يُكتب شيء قبل ضغطة العضو
import React, { useState } from 'react';
import { dropEcoTopic, ECO_TOPIC_AR, peekEcoTopic } from './eco-topic.js';

export default function EcoTopic({ current = '', onTake, win = window }) {
  const [text, setText] = useState(() => peekEcoTopic(win));
  if (!text || text === String(current || '').trim()) return null;
  const done = () => { dropEcoTopic(win); setText(''); };
  return (
    <div className="alert info small stack" role="note" data-testid="eco-topic">
      <p><b>{ECO_TOPIC_AR.title}:</b> <bdi>{text}</bdi></p>
      <p className="muted">{ECO_TOPIC_AR.note}</p>
      <div>
        <button type="button" className="btn sm" onClick={() => { onTake(text); done(); }}>{String(current || '').trim() ? ECO_TOPIC_AR.replace : ECO_TOPIC_AR.take}</button>{' '}
        <button type="button" className="btn ghost sm" onClick={done}>{ECO_TOPIC_AR.drop}</button>
      </div>
    </div>
  );
}
