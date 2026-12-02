// مسار المبادرة (المرحلة 2.5): بطاقة ← فصول ← تقديم ← قبول ← (تأييد الراعي) ← اعتماد، كما يبنيه الخادم (capstonePath في capstone-path.js).
// لكل خطوة متى ومن وبأي صفة، وللاعتماد كيف تم (فرديًا، ضمن دفعة، بتأييد الراعي، تلقائيًا). compact: سطر واحد لملف المشارك
import React from 'react';
import { date } from './leaders.js';

const STATE_AR = { done: 'تمت', current: 'الآن', todo: 'لم تبدأ' };

export function stepLine(s) {
  const who = [s.by_role, s.by].filter(Boolean).join(': ');
  return [s.at ? date(s.at) : null, who || null, s.method_ar ? `اعتُمدت ${s.method_ar}` : null, s.note || null].filter(Boolean).join(' · ');
}

export default function InitiativeStepper({ path, compact = false }) {
  if (!Array.isArray(path) || !path.length) return null;
  const cur = path.find((s) => s.state === 'current');
  if (compact) {
    return (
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
    );
  }
  return (
    <ol className="ist" aria-label="مسار المبادرة" data-testid="initiative-stepper">
      {path.map((s, i) => (
        <li key={s.key} className={`ist-step ist-${s.state}`} aria-current={s.state === 'current' ? 'step' : undefined} data-step={s.key}>
          <span className="ist-dot" aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</span>
          <span className="ist-body">
            <b className="ist-label">{s.label}</b>
            <small className="ist-state">{STATE_AR[s.state]}</small>
            {s.at && <small className="ist-at">{date(s.at)}</small>}
            {(s.by_role || s.by) && <small className="ist-by">{s.by_role}{s.by_role && s.by ? ': ' : ''}{s.by && <bdi>{s.by}</bdi>}</small>}
            {s.method_ar && <small className="ist-method la-chip">اعتُمدت {s.method_ar}</small>}
            {s.note && <small className="ist-note la-muted">{s.note}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}
