// ════════════════════════════════════════════════════════════════
// مركز الرسائل للمشارك: ما أرسلناه إليه (وصل بالبريد أو كتمه)، وما يصله بالبريد لكل فئة
// ════════════════════════════════════════════════════════════════
// المكوّن المشترك MessageCenter (للمشارك والخبير والمنسق) بإجراءات المشارك me.messages (messages.ts).
// رابط ذيل البريد وترويسة الإلغاء يفتحان هذا القسم: /?tab=messages&prefs=<الفئة> (deeplink.js)
import React from 'react';
import { call } from '../api.js';
import MessageCenter from './MessageCenter.jsx';
import { PARTICIPANT_MESSAGES_TEXT } from '../../../supabase/functions/leaders-api/labels.js';

const ACTIONS = { list: 'me.messages', read: 'me.messages-read', prefs: 'me.mail-prefs' };

// عنصر «ينتظرك» يفتح الشاشة التي يُنجز فيها بمرجعه (قرار المالك: تنقل وحده، والإنجاز يغلقه الخادم كما كان).
// مرجع غير معروف يفتح «رحلتي»، فلا يبقى العنصر طريقًا مسدودًا
const BY_PREFIX = [
  [/^(capstone|card|mi-cp|initiative|chapter|sponsor|card-reopen|card-on-behalf)\b/i, 'capstone'],
  [/^(model|handbook|book)\b/i, 'handbook'],
  [/^(lab)\b/i, 'lab'],
  [/^(katon)\b/i, 'katon'],
  [/^(hall|question)\b/i, 'hall'],
  [/^(f360|rater|e360|feedback)\b/i, 'f360'],
  [/^(profile|agreement|account)\b/i, 'profile'],
];
export function participantAnchor(ref) {
  const r = String(ref || '');
  if (!r) return 'home';
  const hit = BY_PREFIX.find(([re]) => re.test(r));
  return hit ? hit[1] : 'home';
}

export default function Messages({ onBack, onUnread, onGo }) {
  return <MessageCenter call={call} actions={ACTIONS} onBack={onBack} backLabel="رجوع إلى رحلتي" onUnread={onUnread}
    text={PARTICIPANT_MESSAGES_TEXT} actionAnchor={participantAnchor} onAction={onGo ? (v) => onGo(v) : undefined} />;
}
