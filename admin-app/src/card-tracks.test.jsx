// المساران «البطاقة ← الوثيقة» في شريط الإدارة (InitiativeStepper) من initiativeTracks نفسها التي يقرؤها المشارك
// (تصور البطاقة والوثيقة 2026-12-12، المرحلة 2)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import InitiativeStepper, { TrackStrip } from './InitiativeStepper.jsx';
import { capstonePath } from '../../supabase/functions/leaders-api/capstone-path.js';
import { initiativeTracks } from '../../supabase/functions/leaders-api/capstone-stage.js';

describe('TrackStrip', () => {
  const tracks = initiativeTracks({ card: { status: 'reviewed' }, doc: { status: 'draft' } });
  it('سطر واحد: بطاقة المبادرة معتمدة ← وثيقة المبادرة مسودة، والحالي معلَّم', () => {
    const html = renderToStaticMarkup(<TrackStrip tracks={tracks} />);
    expect(html).toContain('data-testid="initiative-tracks"');
    expect(html).toContain('<b>بطاقة المبادرة</b>: معتمدة');
    expect(html).toContain('<b>وثيقة المبادرة</b>: مسودة');
    expect(html).toMatch(/data-track="doc" data-current="true"/);
    expect(html).not.toContain('الخبير');
  });
  it('فوق الخطوات في الشريط الكامل والمختصر، وبلا مسارين لا سطر', () => {
    const path = capstonePath({ capstone: { status: 'draft' }, card: { status: 'reviewed' } });
    expect(renderToStaticMarkup(<InitiativeStepper path={path} tracks={tracks} />)).toContain('initiative-tracks');
    expect(renderToStaticMarkup(<InitiativeStepper path={path} compact tracks={tracks} />)).toContain('initiative-tracks');
    expect(renderToStaticMarkup(<InitiativeStepper path={path} />)).not.toContain('initiative-tracks');
    expect(renderToStaticMarkup(<TrackStrip tracks={null} />)).toBe('');
  });
});
