// ════════════════════════════════════════════════════════════════
// دولة المشارك (participants.country، الترحيل 20261130300000): رمز ISO 3166-1 alpha-2 وحده يُخزَّن،
// والاسم العربي يُشتق عند العرض. مصدر واحد للخادم (profile.save وadmin) والواجهتين (الملف، قائمة الخبير، اللوحة)
// ════════════════════════════════════════════════════════════════

// الرموز الرسمية المعيَّنة في ISO 3166-1 (249 رمزًا)
export const COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const CODE_SET = new Set(COUNTRY_CODES);

// بلدان المنطقة أولًا في القائمة، وأسماؤها احتياط إن خلت بيئة التشغيل من بيانات Intl العربية
const FIRST = { SA: 'السعودية', AE: 'الإمارات', KW: 'الكويت', QA: 'قطر', BH: 'البحرين', OM: 'عُمان', YE: 'اليمن', JO: 'الأردن', EG: 'مصر', IQ: 'العراق', SY: 'سوريا', LB: 'لبنان', PS: 'فلسطين', SD: 'السودان', LY: 'ليبيا', TN: 'تونس', DZ: 'الجزائر', MA: 'المغرب', MR: 'موريتانيا', SO: 'الصومال', DJ: 'جيبوتي', KM: 'جزر القمر' };

let names = null;
try { names = new Intl.DisplayNames(['ar'], { type: 'region', fallback: 'none' }); } catch { names = null; }

/** الرمز المنظَّف أو null: يقبل الأحرف الصغيرة والمسافات، ويرفض ما ليس رمزًا معيَّنًا */
export function normCountry(v) {
  const c = String(v ?? '').trim().toUpperCase();
  return CODE_SET.has(c) ? c : null;
}

/** الاسم العربي للرمز، أو الرمز نفسه إن تعذّر، أو '' بلا رمز */
export function countryName(code) {
  const c = normCountry(code);
  if (!c) return '';
  return FIRST[c] || (names && names.of(c)) || c;
}

/** خيارات القائمة: بلدان المنطقة أولًا، ثم البقية مرتبة أبجديًا بالعربية */
export function countryOptions() {
  const rest = COUNTRY_CODES.filter((c) => !FIRST[c]).map((c) => ({ code: c, name: countryName(c) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return [...Object.keys(FIRST).map((c) => ({ code: c, name: FIRST[c] })), ...rest];
}

/** الجهة الفعلية للمشارك: جهة عمله إن كتبها، وإلا اسم الجهة في ملفه إن لم يرتبط بجهة راعية (فهو ما كتبه هو) */
export function employerOf(p) {
  const e = String(p?.employer_name ?? '').trim();
  if (e) return e;
  return !p?.organization_id ? (String(p?.organization_name ?? '').trim() || null) : null;
}

/** ما ينقص للتقرير الإداري: جهة العمل والدولة */
export function employerGaps(p) {
  const gaps = [];
  if (!employerOf(p)) gaps.push('employer');
  if (!normCountry(p?.country)) gaps.push('country');
  return gaps;
}
