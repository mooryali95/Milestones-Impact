// الحرفان الأولان من الاسم بعد اللقب (م/د/أ) للصورة الرمزية: لا صور للخبراء ولا للمشاركين في الملف بعد.
// مصدر واحد لاختيار الخبير (ChooseExpert.jsx) وطابور قرارات الخبير (ExpertPortal.jsx)
export const initialsOf = (name = '') => String(name).replace(/^(م|د|أ|أ\.د)\.?\s+/, '').trim().split(/\s+/).filter((w) => !['بن', 'بنت', 'ابن', 'آل', 'ال'].includes(w)).slice(0, 2).map((w) => w.replace(/^ال/, '')[0] || '').join(' ');
