// اطلاع الجهة المرشِّحة على مستويات مشاركها (قرار المالك 2026-12-02): الجهة رشّحته ودفعت عنه فلها الاطلاع على تفاصيله،
// فلا تُشترط موافقة المشارك. تبقى صلاحية المستويات (scores) التي يمنحها البرنامج للمنسق بوابة وحيدة.
// العمود org_share_consented_at وسجلات consent_events باقية كما هي؛ إعادة الثابت إلى true تعيد البوابة القديمة
export const ORG_SHARE_CONSENT_REQUIRED = false;
/** @param {{ org_share_consented_at?: unknown } | null | undefined} p */
export const orgShared = (p) => !ORG_SHARE_CONSENT_REQUIRED || !!p?.org_share_consented_at;
