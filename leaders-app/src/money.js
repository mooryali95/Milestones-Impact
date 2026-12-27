// المبلغ كما يُعرض للمشارك: الدولار برمزه، وغيره برمز عملته بعده
export const moneyAr = (cents, cur = 'USD') => {
  const c = cents || 0;
  const n = (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return cur === 'USD' ? `$${n}` : `${n} ${cur}`;
};
