// ════════════════════════════════════════════════════════════════
// إجابة القاعة التي تعذّر إرسالها: تُحفظ على الجهاز لصاحبها وحده حتى تُستلم
// ════════════════════════════════════════════════════════════════
// المفتاح يحمل معرّف المشارك: على جهاز مشترك لا تُرسَل إجابة حساب سابق باسم من دخل بعده.
// المفتاح القديم بلا معرّف (قبل هذا الإصلاح) لا يُعرف صاحبه، فلا يُقرأ ولا يُرسل، ويُحذف.
// الخروج يمسح الإجابات المعلقة كلها (clearHallPending)، فلا يبقى على الجهاز شيء من كتابة المشارك بعد خروجه.
export const HALL_PENDING_PREFIX = 'mi_leaders_hall_pending';
export const hallPendingKey = (userId) => `${HALL_PENDING_PREFIX}:${userId}`;

// بلا معرّف لا حفظ على الجهاز: تبقى الإجابة في الذاكرة لهذه الزيارة وحدها
export function hallPending(userId) {
  const key = userId ? hallPendingKey(userId) : null;
  return {
    get() {
      try { localStorage.removeItem(HALL_PENDING_PREFIX); } catch { /* وضع خاص */ }
      if (!key) return null;
      try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
    },
    set(payload) { if (key) try { localStorage.setItem(key, JSON.stringify(payload)); } catch { /* وضع خاص */ } },
    clear() { if (key) try { localStorage.removeItem(key); } catch { /* وضع خاص */ } },
  };
}

export function clearHallPending() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k === HALL_PENDING_PREFIX || k?.startsWith(`${HALL_PENDING_PREFIX}:`)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch { /* وضع خاص */ }
}
