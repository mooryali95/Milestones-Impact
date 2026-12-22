// عنصر «ينتظرك» في صندوق الخبير رابط إلى موضع إنجازه في لوحة /x، بحسب بادئة مرجعه (ref في participant_notifications).
// العرض لا رابط له في الصندوق (رابطه برمزه في بريده وحده)، فيُفتح قسم «طلبات بانتظار ردك» في اللوحة
export const XP_ACTION_ANCHORS = Object.freeze({
  offer: 'xp-offers',
  peer: 'xp-peer',
  f360: 'a360-h',
  model: 'xp-reviews',
  capstone: 'xp-reviews',
  'rater-confirm': 'xp-mine',
  // لجنة التحكيم (المرحلة الثالثة): البند والملخص والعضوية panel:a|s|m:…
  panel: 'xp-panel',
});
export const xpActionAnchor = (ref) => (ref ? XP_ACTION_ANCHORS[String(ref).split(':')[0]] || null : null);
// العرض الذي فيه الموضع: قوائم 360 والمقيّمون و«مشاركوك» في عرضها، والباقي في «صندوقك»
const PEOPLE = Object.freeze(['a360-h', 'xp-mine']);
export const anchorView = (anchor) => (PEOPLE.includes(anchor) ? 'people' : '');
