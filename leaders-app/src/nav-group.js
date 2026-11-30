// الأقسام المقفلة تُجمع تحت عنصر واحد في موضع أولها بسطر سبب يجمع كل قسم مع سبب فتحه (بند المسح 12)، فلا يصير الشريط
// السفلي على الهاتف أغلبه مقفلًا. قسم مقفل واحد يبقى باسمه كما كان
export function groupLocked(items) {
  const locked = items.filter((x) => x.locked);
  if (locked.length < 2) return items;
  const by = new Map();
  for (const x of locked) by.set(x.locked, [...(by.get(x.locked) || []), x.label]);
  const reason = [...by].map(([why, names]) => `${names.join('، ')}: ${why}`).join('. ');
  const at = items.indexOf(locked[0]);
  const open = items.filter((x) => !x.locked);
  return [...open.slice(0, at), { key: 'soon', label: 'قريبًا', locked: reason, group: true, holds: locked.map((x) => x.key) }, ...open.slice(at)];
}
