// ════════════════════════════════════════════════════════════════
// حد المشاريع وطلب الترقية (منظومة Milestone Impact)
// ════════════════════════════════════════════════════════════════
// خمسة مشاريع ينشئها الحساب مجانًا، وما فوقها بقرار المالك. الحد يُفرض في القاعدة عند إنشاء مشروع جديد، فيُرفض
// الإنشاء برسالة تبدأ بـ ECO_PROJECT_LIMIT ولا يُنشأ شيء (العملية ذرية). هنا تُعرف الرسالة ويُعرض طلب الترقية:
// الطلب يصل المالك وهو من يقرر. دالة القاعدة في مخطط public، والعميل هنا على مخطط sspdf، فتُنادى بمخططها.
export const isProjectLimit = (e) => /ECO_PROJECT_LIMIT/.test(String(e?.message || ""));
export const limitOf = (e) => {
  const m = String(e?.message || "").match(/\((\d+)\)/);
  return m ? Number(m[1]) : null;
};
export const limitMessage = (e) => {
  const n = limitOf(e);
  return `بلغت حد المشاريع في حسابك${n ? ` (${n})` : ""}. مشاريعك القائمة كما هي، وإنشاء مشروع جديد يحتاج رفع حدك. هل تطلب الترقية؟`;
};

// يعيد "requested" أو "later". ask ونotify من الواجهة (confirm وalert اليوم)، فلا يعتمد المنطق على شكلهما
export async function offerUpgrade(err, client, { ask, notify }) {
  if (!ask(limitMessage(err))) return "later";
  try {
    const { data, error } = await client.schema("public").rpc("eco_request_upgrade", { p_app: "sspdf" });
    if (error || !data?.ok) { notify("تعذّر إرسال طلب الترقية. حاول بعد قليل."); return "later"; }
    notify("أُرسل طلب الترقية. يصلك القرار في حسابك.");
    return "requested";
  } catch { notify("تعذّر إرسال طلب الترقية. حاول بعد قليل."); return "later"; }
}
