// أجهزة الخبير ومسؤول الجهة: القائمة وإنهاء جلسة أو كل ما عدا الحالية، وتنبيه الدخول من جهاز جديد (كما للمشارك في participant.ts)
import { db, expiresIn, mailLater, must, newDeviceMail, sendMail } from './core.ts';
import { deviceOf } from '../_shared/login-device.js';

type Door = 'expert' | 'org';
const DOORS: Record<Door, { table: string; owner: string; method: string }> = {
  expert: { table: 'expert_sessions', owner: 'expert_id', method: '' },
  org: { table: 'coordinator_sessions', owner: 'coordinator_id', method: ', method' },
};

// journey-guard: جلسات صاحب الحساب نفسه وحده
export async function doorSessions(door: Door, ownerId: string, sessionId: string) {
  const d = DOORS[door];
  const { data, error } = await db.from(d.table).select(`id, user_agent, created_at, last_seen_at${d.method}`).eq(d.owner, ownerId)
    .is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('last_seen_at', { ascending: false, nullsFirst: false }).limit(20);
  if (error) throw error;
  return { success: true, sessions: (data || []).map((x: any) => ({ ...x, current: x.id === sessionId })) };
}

export async function doorRevoke(door: Door, ownerId: string, b: Record<string, any>, sessionId: string) {
  const d = DOORS[door];
  let q = db.from(d.table).update({ revoked_at: new Date().toISOString() }).eq(d.owner, ownerId).is('revoked_at', null).neq('id', sessionId);
  if (b.id) q = q.eq('id', String(b.id));
  must(await q);
  return doorSessions(door, ownerId, sessionId);
}

/** يُسأل قبل كتابة الجلسة الجديدة: لصاحبها دخول سابق، وليس بينها جلسة من المتصفح نفسه. تعذّر القراءة لا يمنع الدخول */
export async function newDeviceAt(door: Door, ownerId: string, ua: string | null | undefined) {
  if (!ua) return false;
  const d = DOORS[door];
  const { data } = await db.from(d.table).select('user_agent').eq(d.owner, ownerId).order('created_at', { ascending: false }).limit(20);
  return (data || []).length > 0 && !(data || []).some((x: any) => x.user_agent === ua);
}

export function tellNewDevice(door: Door, who: { full_name: string; email: string }, ua: string | null | undefined) {
  if (!who.email) return;
  const when = new Date().toLocaleString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  mailLater(sendMail(who.email, 'دخول جديد إلى حسابك', newDeviceMail(who.full_name, deviceOf(ua), when, door), [], { category: 'essential', expiresAt: expiresIn(24) }), 'new device mail');
}
