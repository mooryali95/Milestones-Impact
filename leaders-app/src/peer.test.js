// طلبات الأقران وتأكيد الخبير (المرحلة 8) وملف المشارك للخبير (المرحلة 9): المنطق النقي
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerBlock, authorNameFor, cleanPeerRequest, cleanPeerText, cleanSupervision, continuousAssessment, finalAwaitsViewer, modelStatus, needsFor, PEER_NAMES, requestStatusFor, SUPERVISION_AR, SUPERVISION_DEFAULT } from '../../supabase/functions/leaders-api/logic.js';
import { readAllConfirm } from '../../supabase/functions/leaders-api/model-review.js';
import { returnSuspended } from '../../supabase/functions/leaders-api/labels.js';
import { CONTINUOUS_SOURCE_AR } from '../../supabase/functions/leaders-api/labels.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('نمط الإشراف ونص الطلب', () => {
  it('ثلاثة أنماط معروفة والافتراضي الأقران ويؤكّد الخبير', () => {
    expect(Object.keys(SUPERVISION_AR)).toEqual(['peers_expert', 'expert_only', 'mixed']);
    expect(cleanSupervision('expert_only')).toBe('expert_only');
    expect(cleanSupervision('x')).toBe(SUPERVISION_DEFAULT);
  });
  it('النص يُنظَّف ويُقصّ ويُرفض القصير', () => {
    expect(cleanPeerText('  كيف   أبدأ سجل المعالم؟ ')).toBe('كيف أبدأ سجل المعالم؟');
    expect(() => cleanPeerText('قصير')).toThrow(/قصير/);
    expect(cleanPeerText('ن'.repeat(3000)).length).toBe(2000);
  });
  it('الطلب: المصدر والمرجع والفريق، وفي «الخبير وحده» لا فريق', () => {
    const r = cleanPeerRequest({ text: 'سؤال عن بوابة المرحلة الأولى', source: 'sentence', ref_id: '11111111-1111-1111-1111-111111111111', target_team: 'guide' });
    expect(r).toEqual({ text: 'سؤال عن بوابة المرحلة الأولى', source: 'sentence', ref_id: '11111111-1111-1111-1111-111111111111', target_team: 'guide' });
    expect(cleanPeerRequest({ text: 'سؤال عن بوابة المرحلة الأولى', source: 'free', ref_id: '11111111-1111-1111-1111-111111111111', target_team: 'hacker' })).toMatchObject({ source: 'free', ref_id: null, target_team: null });
    expect(cleanPeerRequest({ text: 'سؤال عن بوابة المرحلة الأولى', target_team: 'guide' }, 'expert_only').target_team).toBeNull();
  });
});

describe('من يجيب وما حالة الطلب', () => {
  const req = { participant_id: 'p1', status: 'open', target_team: 'guide' };
  it('لا يجيب صاحب الطلب، ولا غير الفريق المستهدف، ولا أحد في «الخبير وحده»', () => {
    expect(answerBlock(req, { id: 'p1', team: 'guide' })).toMatch(/طلبك/);
    expect(answerBlock(req, { id: 'p2', team: 'support' })).toMatch(/فريق التوجيه/);
    expect(answerBlock(req, { id: 'p2', team: 'guide' })).toBeNull();
    expect(answerBlock({ ...req, target_team: null }, { id: 'p2', team: null })).toBeNull();
    expect(answerBlock(req, { id: 'p2', team: 'guide' }, 'expert_only')).toMatch(/الخبير وحده/);
    expect(answerBlock({ ...req, status: 'closed' }, { id: 'p2', team: 'guide' })).toMatch(/مغلق/);
  });
  it('الحالة من الإجابات: مفتوح، أُجيب، أكّده الخبير؛ والمخفي لا يُحسب، والمغلق يبقى', () => {
    expect(requestStatusFor([])).toBe('open');
    expect(requestStatusFor([{ status: 'pending' }])).toBe('answered');
    expect(requestStatusFor([{ status: 'hidden' }])).toBe('open');
    expect(requestStatusFor([{ status: 'pending' }, { status: 'corrected' }])).toBe('confirmed');
    expect(requestStatusFor([{ status: 'confirmed' }], 'closed')).toBe('closed');
  });
  it('الاسم يظهر على الإسهام (قرار التصور)، والسياسة قابلة للتبديل من ثابت واحد', () => {
    expect(PEER_NAMES).toBe('always');
    expect(authorNameFor({ status: 'pending' }, 'سارة الأحمد')).toBe('سارة الأحمد');
    expect(authorNameFor({ status: 'pending' }, '')).toBe('زميل');
  });
});

describe('«المطلوب منك الآن» في ملف المشارك (المرحلة 9)', () => {
  it('سطر لكل ما ينتظر الخبير، ولا شيء حين لا شيء', () => {
    expect(needsFor({})).toEqual([]);
    const n = needsFor({
      submissions: [{ status: 'submitted' }, { status: 'reviewed' }],
      milestones: [{ status: 'late', done: false }, { status: 'done', done: true, scores: {} }, { status: 'done', done: true, scores: { impact: 3 } }],
      final: { status: 'pending' }, peerAnswers: [{ status: 'pending' }, { status: 'confirmed' }], sessions: [{ to_rate: true }],
    });
    // H2: المعلم المتأخر دين على المشارك، يخرج من «بانتظارك» إلى مؤشر «عالق» (delayOf)
    expect(n.map((x) => x.key)).toEqual(['submissions', 'rubric', 'final', 'peer', 'rate']);
    expect(n.find((x) => x.key === 'peer').text).toBe('إجابة واحدة من زملائه بانتظار تأكيدك');
    expect(needsFor({ final: { status: 'returned' } })[0].key).toBe('final_returned');
  });
  it('وثيقة المبادرة المسلّمة بوابة تتقدم السطور، ولا سطر لغير المسلّمة (R2، القسم 11)', () => {
    const n = needsFor({ submissions: [{ status: 'submitted' }], capstone: { status: 'submitted' } });
    expect(n[0]).toMatchObject({ key: 'capstone', n: 1, gate: true });
    expect(n[0].text).toContain('وثيقة المبادرة');
    for (const status of ['draft', 'returned', 'accepted', 'approved']) expect(needsFor({ capstone: { status } })).toEqual([]);
    expect(needsFor({ capstone: null })).toEqual([]);
  });  it('التقييم المرفوع ينتظر من يعتمده لا من أعدّه أو عدّله أو حُجب صوته (H2)', () => {
    const fin = { status: 'pending', submitted_by: 'Prep@x.sa', adjust: { edited_by: ['ed@x.sa'] } };
    expect(needsFor({ final: fin, viewer: 'prep@x.sa' })).toEqual([]);
    expect(needsFor({ final: fin, viewer: 'ed@x.sa' })).toEqual([]);
    expect(needsFor({ final: fin, viewer: 'other@x.sa' })[0].key).toBe('final');
    expect(needsFor({ final: { ...fin, vote_block: 'محجوب' }, viewer: 'other@x.sa' })).toEqual([]);
    expect(finalAwaitsViewer(fin, null)).toBe(true);
    expect(needsFor({ final: { status: 'returned', submitted_by: 'prep@x.sa' }, viewer: 'prep@x.sa' })[0].key).toBe('final_returned');
  });
});

describe('«قرأتها كلها» بتأكيد يسمي العدد (H10)', () => {
  it('العدد واسم المشارك في نص التأكيد', () => {
    expect(readAllConfirm({ name: 'نورة', items: [{}, {}, {}] })).toContain('3 تسليمات من نورة');
    expect(readAllConfirm({ name: 'نورة', items: [{}] })).toContain('تسليمًا واحدًا');
    expect(readAllConfirm({ name: 'نورة', items: [{}] })).toContain('لا يُتراجع');
  });
});

describe('الإعادة بتعليق الاحتساب أو إبقائه (H9)', () => {
  it('المعاد المعلّق لا يكمل المتطلب ولا يدخل التقييم المستمر، والقديم بلا القيمة محتسب', () => {
    expect(returnSuspended({ status: 'returned', return_counts: false })).toBe(true);
    expect(returnSuspended({ status: 'returned', return_counts: true })).toBe(false);
    expect(returnSuspended({ status: 'returned' })).toBe(false);
    expect(returnSuspended({ status: 'submitted', return_counts: false })).toBe(false);
    const c = { model_key: 'stage-gate' };
    expect(modelStatus(c, { 'stage-gate': { status: 'returned', return_counts: false } }).done).toBe(false);
    expect(modelStatus(c, { 'stage-gate': { status: 'returned', return_counts: true } }).done).toBe(true);
    expect(modelStatus(c, { 'stage-gate': { status: 'returned' } }).done).toBe(true);
    const ca = continuousAssessment({ models: [{ status: 'returned', return_counts: false, rating: 4, reviewed_at: '2026-11-01' }] });
    const kept = continuousAssessment({ models: [{ status: 'returned', return_counts: true, rating: 4, reviewed_at: '2026-11-01' }] });
    expect(JSON.stringify(ca)).not.toEqual(JSON.stringify(kept));
  });
});

describe('الحراس: المصدر الواحد لطلبات الأقران والملف', () => {
  it('peer مصدر في التقييم المستمر ووزنه في إعداد البرنامج، والترحيل يسجّل نفسه', () => {
    expect(CONTINUOUS_SOURCE_AR.peer).toBeTruthy();
    expect(read('supabase/functions/leaders-api/final.js')).toMatch(/sources: \{ quizzes: 1, models: 1, milestones: 1, lab: 1, katon: 0, peer: 1 \}/);
    const mig = read('supabase/migrations/20261105170000_leaders_peer_requests.sql');
    expect(mig).toMatch(/supervision text not null default 'peers_expert'/);
    expect(mig).toMatch(/create table if not exists leaders\.peer_requests/);
    expect(mig).toMatch(/create table if not exists leaders\.peer_answers/);
    const programs = read('supabase/functions/leaders-api/programs.ts');
    expect(programs).toMatch(/row\.supervision = cleanSupervision\(b\.supervision\)/);
    expect(programs).toMatch(/const COHORT_COLS = '\*';/);   // عمود لم يُرحَّل بعد لا يُفشل قراءة الدفعات
  });
  it('إجراءات الخبير في المسار الصحيح: الملف والختامي والمعالم والقاعة والأقران على xp.*، والخبير فاعل system في السجل', () => {
    const idx = read('supabase/functions/leaders-api/index.ts');
    for (const a of ['xp.participants', 'xp.participant', 'xp.final-eval-vote', 'xp.final-eval-save', 'xp.milestone', 'xp.hall-open', 'xp.hall-close', 'xp.peer-list', 'xp.peer-review', 'xp.peer-answer', 'peer.ask', 'peer.answer', 'admin.peer']) expect(idx, a).toContain(`'${a}'`);
    expect(idx).toMatch(/'admin\.participant': \(_a, b\) => FL\.participantFile\(/);   // المصدر الواحد للملف: الإدارة والخبير
    const file = read('supabase/functions/leaders-api/file.ts');
    expect(file).toMatch(/actor: 'system'/);
    // التصويت لجهة القرار (م2ب: القائد أو نائبه المعتمد في الدفعة ذات الفريق، ومستشار الدفعة في غيرها)، وبمفتاح الرؤية adv_final_edit: الحارسان في requireFinalEdit
    expect(file).toMatch(/async function requireFinalEdit\(e: any, b: Body\)[^{]*\{\s*const pid[^\n]*\n\s*const d = await finalDeciderOf\(e, pid\);\s*\n\s*requireVisible\(await visibilityOfParticipant\(pid\), 'adv_final_edit'\)/);
    expect(file).toMatch(/async function finalDeciderOf\([\s\S]*?await requireAdvisorOf\(e, pid\)/);
    expect(file).toMatch(/const d = await requireFinalEdit\(e, b\); return F\.vote/);
    expect(read('supabase/functions/leaders-api/peer.ts')).toMatch(/audit\('system', e\.email, `peer\.\$\{status\}`/);
    // القاعة بمنطق واحد في اللوحة والبوابة وشاشة العرض (useHall.js)، فحراسها واحدة
    for (const f of ['shared/hall/HallControl.jsx', 'leaders-app/src/screens/HallRoom.jsx', 'leaders-app/src/screens/HallDisplay.jsx']) expect(read(f), f).toMatch(/import \{[^}]*useHall[^}]*\} from '[./a-z]*\/useHall\.js'/);
    expect(read('admin-app/src/screens/Hall.jsx')).toContain("import HallControl from '../../../shared/hall/HallControl.jsx'");
    // في البوابة تُحمَّل كسولة (تقسيم حزمة الخبير)
    expect(read('leaders-app/src/screens/ExpertPortal.jsx')).toContain("const HallRoom = lazyRetry(() => import('./HallRoom.jsx'));");
    // وعد «كاتون» صار حقيقيًا: الملاحظة تُرفع طلب توجيه
    expect(read('leaders-app/src/KatonAnswer.jsx')).not.toContain('ليراها خبيرك وفريقك');
    expect(read('leaders-app/src/KatonAnswer.jsx')).toMatch(/onAsk\(note\.trim\(\)\)/);
  });
});
