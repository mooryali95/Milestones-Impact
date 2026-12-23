// الخطوة التي اتفق عليها المشارك مع خبيره في آخر جلسة (coach-thread.ts): سطر واحد في رحلته حيث كان، سبرنتات أو مراحل أو ختام
import React from 'react';
import '../agreed-step.css';
import { fmtDate } from '../journey-copy.js';
import { THREAD_AR } from '../../../supabase/functions/leaders-api/coach-thread-copy.js';

export default function AgreedStep({ step }) {
  if (!step?.text) return null;
  return (
    <div className="agreed-step" data-testid="coach-step">
      <b>اتفقت{step.with ? ` مع ${step.with}` : ''} على: {step.text}</b>
      <small>{step.at ? `في جلسة ${fmtDate(step.at)}. ` : ''}{THREAD_AR.again} {THREAD_AR.seen}</small>
    </div>
  );
}
