// من يدخل من هذا الجهاز: بريده يُحفظ هنا لمن اختار «ابقني داخلًا» وحده، فيدخل في المرة التالية بضغطة. يُعرض مقنّعًا، و«لست أنت؟» يمحوه
const KEY = 'mi_admin_who';
export const who = {
  get() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } },
  set(email) { try { if (email) localStorage.setItem(KEY, email); else localStorage.removeItem(KEY); } catch { /* التخزين محجوب */ } },
};
// أول حرف والنطاق يكفيان صاحبه ليعرف حسابه، ولا يكفيان غيره
export const maskEmail = (email) => String(email || '').replace(/^(.)[^@]*(?=@)/, '$1•••');
