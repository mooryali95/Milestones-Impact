// مسار المبادرة (المرحلة 2.5): بطاقة ← فصول ← تقديم ← قبول ← (تأييد الراعي) ← اعتماد، كما يبنيه الخادم (capstonePath في capstone-path.js).
// لكل خطوة متى ومن وبأي صفة، وللاعتماد كيف تم (فرديًا، ضمن دفعة، بتأييد الراعي، تلقائيًا). compact: سطر واحد لملف المشارك
import React from 'react';
import { date } from './leaders.js';

const STATE_AR = { done: 'تمت', current: 'الآن', todo: 'لم تبدأ' };

/** المساران «البطاقة ← الوثيقة» من initiativeTracks (capstone-stage.js) نفسها التي يقرؤها المشارك: سطر واحد فوق الخطوات
 * @param {{ tracks?: { key: string, title: string, label: string, done: boolean, current: boolean }[] | null }} props */
export function TrackStrip({ tracks }) {
  if (!Array.isArray(tracks) || !tracks.length) return null;
  return (
    <ol className="ist-tracks" aria-label="مسارا المبادرة" data-testid="initiative-tracks">
      {tracks.map((t) => (
        <li key={t.key} className={`ist-track${t.done ? ' ist-done' : t.current ? ' ist-current' : ''}`} data-track={t.key} data-current={t.current || undefined}>
          <b>{t.title}</b>: {t.label}{t.done ? <span aria-hidden="true"> ✓</span> : null}
        </li>
      ))}
    </ol>
  );
}

// لا بريد في الشريط أبدًا: الخادم يحل الفريق اسمًا وصفة (capstone-path.js)، وهذا حارس العرض إن وصل بريد من حمولة قديمة
const noMail = (v) => (typeof v === 'string' && v.includes('@') ? null : v);

export function stepLine(s) {
  const who = [noMail(s.by_role), noMail(s.by)].filter(Boolean).join(': ');
  return [s.at ? date(s.at) : null, who || null, s.method_ar ? `اعتُمدت ${s.method_ar}` : null, s.note || null].filter(Boolean).join(' · ');
}

export default function InitiativeStepper({ path, compact = false, tracks = null, selected = null, onSelect = null, renderPanel = null }) {
  if (!Array.isArray(path) || !path.length) return null;
  const cur = path.find((s) => s.state === 'current');
  if (compact) {
    return (<div className="ist-wrap">
      <TrackStrip tracks={tracks} />
      <ol className="ist ist-compact" aria-label={`مسار المبادرة${cur ? `، الخطوة الحالية: ${cur.label}` : '، اكتمل'}`} data-testid="initiative-stepper-compact">
        {path.map((s) => (
          <li key={s.key} className={`ist-step ist-${s.state}`} title={[`${s.label}: ${STATE_AR[s.state]}`, stepLine(s)].filter(Boolean).join(' · ')}
            aria-current={s.state === 'current' ? 'step' : undefined}>
            <span className="ist-dot" aria-hidden="true" />
            <span className="ist-label">{s.label}</span>
            {/* التاريخ والفاعل والطريقة لقارئ الشاشة ولوحة المفاتيح؛ title تكملة للفأرة وحدها */}
            <span className="sr-only">{`: ${STATE_AR[s.state]}${stepLine(s) ? ` · ${stepLine(s)}` : ''}`}</span>
          </li>
        ))}
      </ol>
    </div>);
  }
  // المرحلة 6: كل خطوة زر يفتح لوحًا واحدًا تحته (aria-expanded/aria-controls)، والضغط ثانية أو Escape يغلقه ويعيد التركيز للخطوة.
  // بلا onSelect يبقى الشريط ثابتًا كما كان (ملف المشارك وأي عرض آخر)
  const interactive = typeof onSelect === 'function';
  const open = interactive && selected ? path.find((s) => s.key === selected) : null;
  const focusStep = (k) => requestAnimationFrame(() => document.querySelector(`[data-testid="initiative-stepper"] [data-step="${k}"] button`)?.focus());
  const onKey = (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); onSelect(null); focusStep(open.key); } };
  const body = (s, i) => (<>
    <span className="ist-dot" aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</span>
    <span className="ist-body">
      <b className="ist-label">{s.label}</b>
      <small className="ist-state">{STATE_AR[s.state]}</small>
      {s.at && <small className="ist-at">{date(s.at)}</small>}
      {(noMail(s.by_role) || noMail(s.by)) && <small className="ist-by">{noMail(s.by_role)}{noMail(s.by_role) && noMail(s.by) ? ': ' : ''}{noMail(s.by) && <bdi>{noMail(s.by)}</bdi>}</small>}
      {s.method_ar && <small className="ist-method la-chip">اعتُمدت {s.method_ar}</small>}
      {s.note && <small className="ist-note la-muted">{s.note}</small>}
    </span>
  </>);
  return (<div className="ist-wrap" onKeyDown={interactive ? onKey : undefined}>
    <TrackStrip tracks={tracks} />
    <ol className={`ist${interactive ? ' ist-live' : ''}`} aria-label="مسار المبادرة" data-testid="initiative-stepper">
      {path.map((s, i) => (
        <li key={s.key} className={`ist-step ist-${s.state}${open?.key === s.key ? ' ist-open' : ''}`} aria-current={s.state === 'current' ? 'step' : undefined} data-step={s.key}>
          {interactive
            ? <button type="button" className="ist-btn" id={`ist-step-${s.key}`} aria-expanded={open?.key === s.key} aria-controls={open?.key === s.key ? 'ist-panel' : undefined} onClick={() => onSelect(open?.key === s.key ? null : s.key)}>{body(s, i)}</button>
            : body(s, i)}
        </li>
      ))}
    </ol>
    {open && (
      <div id="ist-panel" className="ist-panel" role="region" aria-labelledby={`ist-step-${open.key}`} data-testid="ist-panel" data-step={open.key}>
        {renderPanel ? renderPanel(open) : null}
      </div>
    )}
  </div>);
}
