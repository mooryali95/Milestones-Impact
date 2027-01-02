// ════════════════════════════════════════════════════════════════
// مبادرة بدأت في جهة سابقة: الجهة الحالية تعرف أنها أُنجزت أو بدأت، ولا ترى منها اسمًا ولا كلفة ولا وثيقة
// ════════════════════════════════════════════════════════════════
// القاعدة وحدها بلا قراءة (القراءة في prior-org.ts). المصدر سجل التغييرات: كل نقل من جهة يُكتب للمشارك بجهته قبله (participant.org).

export const PRIOR_ORG_AR = Object.freeze({
  done: 'أُنجز سابقًا', name: 'مبادرة بدأت في جهة سابقة',
  refused: 'هذه المبادرة بدأت في جهة سابقة، فلا تُعرض وثيقتها لجهتك', skip: 'بدأت في جهة سابقة', note: 'تفاصيلها عند جهتها السابقة، ولا تُعرض هنا.',
});
const at = (v) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };

/** أول أثر للمبادرة: صف الوثيقة أو البطاقة، أو ما لا يتغير من أثرها (traces: أول مراجعة وأول نقاط)، أيها أسبق. null: لا مبادرة
 * @param {any} cap @param {any} card @param {(string|null|undefined)[]} [traces] */
export function initiativeStart(cap, card, traces = []) {
  if (!cap && !card) return null;
  const all = [cap?.created_at, cap?.submitted_at, cap?.approved_at, card?.submitted_at, card?.reviewed_at, card?.previous_at, card?.updated_at, ...traces].map(at).filter((x) => x != null);
  return all.length ? Math.min(...all) : null;
}

/**
 * أول جهة عاشت فيها المبادرة بعد بدئها، من نقلاته المرتبة. غير جهته الآن: تُحجب عنها. من بدأها في المنصة العامة ثم دخل جهة واحدة تبقى
 * ظاهرة لها، ومن عاد إلى جهته الأولى كذلك.
 * @param {{ org?: string|null, start: number|null, approved_at?: string|null, moves: { from: string|null, at: string }[] }} x
 * @returns {{ done: boolean } | null}
 */
export function priorOrg({ org = null, start, approved_at = null, moves }) {
  if (start == null) return null;
  const first = [...(moves || [])].sort((a, b) => (at(a.at) ?? 0) - (at(b.at) ?? 0)).find((m) => m.from && (at(m.at) ?? 0) >= start);
  if (!first || first.from === org) return null;
  const ok = at(approved_at);
  return { done: ok != null && ok <= (at(first.at) ?? 0) };
}
