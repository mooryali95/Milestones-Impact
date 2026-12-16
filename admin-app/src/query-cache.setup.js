// ذاكرة القراءة على مستوى الوحدة (query-cache.js) تبقى بين اختبارات الملف الواحد، فتُفرَّغ بعد كل اختبار
// حتى لا يقرأ اختبار ردًا محفوظًا من اختبار قبله
import { afterEach } from 'vitest';
import { capDetailCache, capListCache } from './query-cache.js';

afterEach(() => { capListCache.clear(); capDetailCache.clear(); });
