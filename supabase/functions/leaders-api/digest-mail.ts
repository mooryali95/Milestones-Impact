// شكل الملخص اليومي في البريد (التصميم المعتمد 2026-12-24): رأس داكن فيه كم قرارًا ينتظر وزر واحد إلى الأقدم، ثم سطر لكل نوع
// بعدده الكبير واسمه وما تأخر منه، ثم ما وقع منذ الملخص السابق على أرضية رملية. جداول وأنماط سطرية كغيره من البريد (mail.ts)،
// فيظهر كما هو في Outlook وGmail. أعداد وروابط من الفهرس، بلا اسم ولا بريد.
import { esc, MAIL } from '../_shared/mail.ts';
import { MAIL_BODY_CLOSE, MAIL_BODY_OPEN } from '../_shared/message-brief.js';

const FONT = `'Noto Kufi Arabic','Segoe UI',Tahoma,Arial,sans-serif`;
const LATIN = `'Helvetica Neue',Arial,sans-serif`;
const RTL = 'dir="rtl" align="right"';
// تأخر على الرأس الداكن (ember) وعلى الورق (st-bad): قيمتا brand.js
const EMBER = '#F0A08A', LATE = '#9B2C1F', SAND = '#F2EDE1', DIM = '#A9BBBF';

export type DeskRow = { n: string; label: string; late?: string; href: string };
export type SinceRow = { label: string; text: string; href: string };
export type DigestDesk = { day: string; head: string; sub?: string; tone?: 'late' | 'calm'; action: { href: string; label: string }; rows: DeskRow[]; notes?: string[]; since: SinceRow[]; why: string; preheader: string; title: string; footnote: string };

const link = (href: string, label: string, color: string, weight = 400) => `<a dir="rtl" href="${esc(href)}" style="color:${color};text-decoration:none;font-weight:${weight}">${esc(label)}</a>`;

export function digestDeskMail(d: DigestDesk) {
  const rows = d.rows.map((r) => `<tr>
<td ${RTL} valign="middle" style="padding:9px 0;width:64px;font-family:${LATIN};font-size:32px;line-height:1.3;font-weight:300;color:${MAIL.graphite};text-align:right">${esc(r.n)}</td>
<td ${RTL} valign="middle" style="padding:9px 0;font-size:16px;line-height:1.7;text-align:right">${link(r.href, r.label, MAIL.graphite)}</td>
<td dir="rtl" align="left" valign="middle" style="padding:9px 0;font-size:14px;line-height:1.7;color:${LATE};text-align:left;white-space:nowrap">${r.late ? esc(r.late) : '&nbsp;'}</td></tr>`).join('');
  const notes = (d.notes || []).map((n) => `<p ${RTL} style="font-size:14px;line-height:1.9;margin:12px 0 0;color:${MAIL.text};text-align:right">${esc(n)}</p>`).join('');
  const since = d.since.map((r) => `<tr>
<td ${RTL} valign="top" style="padding:5px 0 5px 16px;font-size:14px;line-height:1.8;text-align:right;white-space:nowrap">${link(r.href, r.label, MAIL.text)}</td>
<td ${RTL} valign="top" style="padding:5px 0;font-size:14px;line-height:1.8;font-weight:600;color:${MAIL.graphite};text-align:right">${esc(r.text)}</td></tr>`).join('');
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(d.title)}</title></head>
<body style="margin:0;padding:0;background:${MAIL.ground};font-family:${FONT};color:${MAIL.graphite};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(d.preheader)}&#8203;${'&nbsp;&zwnj;'.repeat(40)}</div>
<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" bgcolor="${MAIL.ground}" style="background:${MAIL.ground};text-align:right"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;text-align:right">
<tr><td ${RTL} bgcolor="${MAIL.graphite}" style="background:${MAIL.graphite};padding:34px 40px 38px;text-align:right">
  <div dir="ltr" align="right" style="font-family:${LATIN};font-size:17px;line-height:1;color:${MAIL.ivory};text-align:right;white-space:nowrap"><span style="color:${MAIL.copper};font-size:12px;vertical-align:2px">&#9670;</span>&nbsp;&nbsp;<b style="font-weight:700">Milestone</b> <span style="font-weight:300">Impact</span></div>
  ${MAIL_BODY_OPEN}<p ${RTL} style="font-size:15px;line-height:1.7;margin:28px 0 0;color:${DIM};text-align:right">${esc(d.day)}</p>
  <h1 ${RTL} style="font-family:${FONT};font-size:34px;line-height:1.5;font-weight:300;margin:2px 0 0;color:${MAIL.ivory};text-align:right">${esc(d.head)}</h1>
  ${d.sub ? `<p ${RTL} style="font-size:15px;line-height:1.8;margin:6px 0 0;color:${d.tone === 'late' ? EMBER : DIM};text-align:right">${esc(d.sub)}</p>` : ''}
  <table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="margin:24px 0 0"><tr><td bgcolor="${MAIL.copper}" style="background:${MAIL.copper}"><a dir="rtl" href="${esc(d.action.href)}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;line-height:1.4;font-weight:700;color:${MAIL.ink};text-decoration:none">${esc(d.action.label)}</a></td></tr></table>
</td></tr>
${rows || notes ? `<tr><td ${RTL} bgcolor="${MAIL.paper}" style="background:${MAIL.paper};padding:24px 40px 28px;text-align:right">${rows ? `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="text-align:right">${rows}</table>` : ''}${notes}</td></tr>` : ''}
${since ? `<tr><td ${RTL} bgcolor="${SAND}" style="background:${SAND};padding:24px 40px 26px;text-align:right"><p ${RTL} style="font-size:15px;line-height:1.7;font-weight:700;margin:0 0 8px;color:${MAIL.graphite};text-align:right">منذ الملخص السابق</p><table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="text-align:right">${since}</table></td></tr>` : ''}
</table>${MAIL_BODY_CLOSE}
<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px"><tr><td ${RTL} style="padding:18px 40px 0;font-size:12px;line-height:1.9;color:${MAIL.muted};text-align:right">${esc(d.why)}<br>${esc(d.footnote)}</td></tr></table>
</td></tr></table></body></html>`;
}
