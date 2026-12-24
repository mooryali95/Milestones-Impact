// ════════════════════════════════════════════════════════════════
// المرحلة كما تُعرض: تعريف واحد لشاشة الجهة (coord.js) وملفي Excel وCSV (participants-export.js) والتقرير المطبوع (reports.js)
// ════════════════════════════════════════════════════════════════
// مرحلة الرحلة الجارية لمن في البرنامج، وحالته الإدارية لمن خرج منه أو لم تُحسب رحلته. بلا قاعدة ولا واجهة
import { participantStatusAr } from './labels.js';
import { inProgram } from './logic.js';

/** @param {{ status?: string, stage?: string|null, level_provisional?: boolean }} p @returns {string} */
export const stageOf = (p) => (inProgram(p.status) && p.stage) || participantStatusAr(p);
