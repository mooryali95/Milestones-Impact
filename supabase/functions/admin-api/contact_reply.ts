// رد الإدارة على طلب تواصل من اللوحة: نص مجرد بقالب المنصة إلى بريد صاحب الطلب. النص لا يُحفظ عندنا، ويُسجَّل أن ردًا أُرسل وحده
import { bdi, mailShell, mailText, plain } from "../_shared/mail.ts";

export const REPLY_MAX = 4000;
export const REPLY_SUBJECT = "ردّ على رسالتك إلى Milestone Impact";
// صيغة تُرسل إليها رسالة: بلا مسافات ولا فواصل ولا أسطر، فلا يُحقن مستقبِل ثانٍ
const EMAIL = /^[^\s@?&#<>"',;:]+@[^\s@?&#<>"',;:]+\.[^\s@?&#<>"',;:]+$/;
export const replyTo = (email: unknown) => { const e = String(email ?? "").trim(); return e.length <= 254 && EMAIL.test(e) ? e : null; };
/** النص بعد تنظيفه، وnull إن خلا أو جاوز الحد (لا يُقص رد شخص في صمت) */
export function replyText(v: unknown) {
  const t = String(v ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return t.length >= 2 && t.length <= REPLY_MAX ? t : null;
}
/** كل فقرة وحدها، والأسطر داخلها أسطر. كل حرف كتبه إنسان يمر بالتهريب */
export function replyHtml(name: unknown, text: string) {
  const who = plain(name);
  const parts = text.split(/\n{2,}/).map((p) => mailText(p.split("\n").map((l) => bdi(l)).join("<br>")));
  return mailShell("ردّ على رسالتك", `
${mailText(who ? `أهلًا ${bdi(who)}،` : "أهلًا،")}
${parts.join("\n")}`, { preheader: plain(text, 90), footnote: "للرد على هذه الرسالة أجب عليها مباشرة." });
}
/** سبب تعذر الإرسال بكلام يفهمه المدير */
export const REPLY_FAIL: Record<string, string> = {
  mail_cap: "بلغ بريد اليوم حده، فلم يُرسل الرد. نصك باقٍ هنا، أرسله غدًا أو رد من بريدك.",
  mail_kind: "بلغ بريد اليوم حده، فلم يُرسل الرد. نصك باقٍ هنا، أرسله غدًا أو رد من بريدك.",
  mail_share: "بلغ بريد اليوم حده، فلم يُرسل الرد. نصك باقٍ هنا، أرسله غدًا أو رد من بريدك.",
};
export const replyFail = (reason?: string) => REPLY_FAIL[String(reason)] || "تعذّر إرسال الرد، ونصك باقٍ هنا. حاول مرة أخرى.";
