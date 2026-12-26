// هل الشاشة شاشة هاتف؟ العرض نفسه في spine.css (900px)، يقرؤه الفصل والمتابعة ليختارا شكل الكتابة الأصل
export const PHONE_MQ = '(max-width: 900px)';
export const onPhone = () => { try { return typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_MQ).matches; } catch { return false; } };
