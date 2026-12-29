// أيقونات القائمة الجانبية وشاشة البداية: خط واحد بلون النص نفسه، ومساحة 20×20. رمز العلامة بألوان الهوية (رموز، لا قيم حرفية)
import React from 'react';

const P = {
  home: <path d="M3 3h6v8H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 13h6v4H3z" />,
  eye: <><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z" /><circle cx="10" cy="10" r="2.2" /></>,
  live: <><circle cx="10" cy="10" r="2" /><path d="M6 6a5.600 5.600 0 0 0 0 8M14 6a5.600 5.600 0 0 1 0 8M3.500 3.500a9.200 9.200 0 0 0 0 13M16.500 3.500a9.200 9.200 0 0 1 0 13" /></>,
  message: <path d="M3 4h14v10H9l-4 3v-3H3z" />,
  programs: <path d="M4 4h12v4H4zM4 12h12v4H4z" />,
  people: <><circle cx="7.5" cy="7" r="3" /><path d="M2 17c0-3.3 2.2-5 5.5-5s5.5 1.7 5.500 5M13 4.300a3 3 0 0 1 0 5.400M15 12.400c1.900.6 3 2.200 3 4.600" /></>,
  org: <path d="M3 17V6l6-3v14M9 8h8v9M2 17h16M12 11h2M12 14h2" />,
  doc: <path d="M4 2.500h8l4 4v11H4zM12 2.500v4h4M7 11h6M7 14h4" />,
  calendar: <path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4" />,
  table: <path d="M3 4h14v12H3zM3 8h14M8 8v8" />,
  star: <path d="m10 3 2.200 4.500 5 .7-3.600 3.500.9 5L10 14.300 5.500 16.700l.9-5L2.800 8.200l5-.7z" />,
  bars: <path d="M3 17h14M4.500 14v-4M10 14V6M15.500 14V3" />,
  line: <path d="M3 3v14h14M6 13l3.500-4 3 2.500L17 6" />,
  award: <><circle cx="10" cy="7.500" r="4.500" /><path d="m7 11.500-1.500 6L10 15l4.500 2.500-1.500-6" /></>,
  ring: <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="2.500" /></>,
  path: <><circle cx="4.500" cy="15.500" r="2" /><circle cx="15.500" cy="4.500" r="2" /><path d="M6.500 15.500H12a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h5.500" /></>,
  book: <path d="M10 5.500C8 4 5.500 3.500 3 3.500v12c2.500 0 5 .5 7 2 2-1.500 4.500-2 7-2v-12c-2.500 0-5 .5-7 2zM10 5.500v12" />,
  volume: <path d="M5 3h11v14H5a1.500 1.500 0 0 1 0-3h11M3.500 15.500v-11A1.500 1.500 0 0 1 5 3" />,
  stack: <path d="m10 3 7 3.500-7 3.500-7-3.500zM3 10l7 3.500 7-3.500M3 13.500 10 17l7-3.500" />,
  game: <path d="M10 3 17 10l-7 7-7-7zM10 7v6M7 10h6" />,
  flask: <path d="M8 3h4M8.500 3v5L4 16.500h12L11.500 8V3M6 13h8" />,
  question: <><circle cx="10" cy="10" r="7.200" /><path d="M8 8a2 2 0 1 1 2.800 1.800c-.6.3-.8.7-.8 1.400M10 13.800v.2" /></>,
  steps: <path d="M3 17h4v-4h4V9h4V5h2" />,
  tracks: <path d="M4 3v14M10 3v14M16 3v14M4 7h6M10 12h6" />,
  card: <path d="M2.500 5h15v10h-15zM2.500 8.500h15M5 12h3" />,
  mail: <path d="M3 5h14v10H3zM3 5.500l7 5.500 7-5.500" />,
  template: <path d="M3 3h14v14H3zM3 7h14M6.500 10.500h7M6.500 13.500h4" />,
  pulse: <path d="M2.500 10H6l2-5 4 10 2-5h3.500" />,
  spark: <path d="M9 3.500 10.500 8l4.500 1.500-4.500 1.500L9 15.500 7.500 11 3 9.500 7.500 8zM15.500 13l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z" />,
  sliders: <path d="M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4" />,
  matrix: <path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z" />,
  plan: <path d="M3 4h7v3H3zM7 8.500h8v3H7zM10 13h7v3h-7z" />,
  file: <path d="M4 3h12v14H4zM7 7h6M7 10h6M7 13h3" />,
  globe: <><circle cx="10" cy="10" r="7.200" /><path d="M2.800 10h14.400M10 2.800c4.500 4.500 4.500 9.900 0 14.400M10 2.800c-4.500 4.500-4.500 9.900 0 14.400" /></>,
  network: <><circle cx="10" cy="4.500" r="2" /><circle cx="4.500" cy="15" r="2" /><circle cx="15.500" cy="15" r="2" /><path d="M9 6.300 5.500 13.200M11 6.300l3.500 6.900M6.500 15h7" /></>,
  shelf: <path d="M4 4h3v12H4zM7 4h3v12H7zM11.500 5l2.800-.8 3 11.200-2.800.8z" />,
  search: <><circle cx="9" cy="9" r="5.500" /><path d="m13 13 4 4" /></>,
  gear: <><circle cx="10" cy="10" r="2.600" /><path d="M10 2.500v3M10 14.500v3M2.500 10h3M14.500 10h3M4.700 4.700l2.100 2.100M13.200 13.200l2.100 2.100M15.300 4.700l-2.100 2.100M6.800 13.200l-2.100 2.100" /></>,
  exit: <path d="M8 3H3v14h5M13 6l-4 4 4 4M9 10h9" />,
  more: <path d="M3 6h14M3 10h14M3 14h14" />,
  seal: <><path d="M10 2.500 16 5v5c0 3.700-2.500 6.200-6 7.500C6.500 16.200 4 13.700 4 10V5z" /><path d="m7.300 9.800 2 2 3.500-3.800" /></>,
  chevron: <path d="m5 8 5 5 5-5" />,
  back: <path d="m7.5 5 5 5-5 5" />,
  dots: <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth="2.6" />,
  filter: <path d="M3.5 6h13M6 10h8M8.5 14h3" />,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
};
export const Icon = ({ name, className = '' }) => <svg className={`ico${className ? ` ${className}` : ''}`} viewBox="0 0 20 20" aria-hidden="true" focusable="false">{P[name]}</svg>;

// أيقونة كل قسم وسياق. قسم بلا أيقونة هنا يفشل به sidebar.test.jsx فلا يظهر بند ناقص
export const NAV_ICON = {
  overview: 'home', insight: 'eye', hall: 'live', contacts: 'message',
  programs: 'programs', participants: 'people', orgs: 'org', capstones: 'doc', activities: 'calendar', progress: 'table', experts: 'star',
  impact: 'bars', analytics: 'line', certs: 'award', f360: 'ring',
  journey: 'path', handbook: 'book', book: 'volume', library: 'shelf', content: 'stack', katon: 'game', lab: 'flask', assessment: 'question', levels: 'steps', proofs: 'seal', tracks: 'tracks',
  payments: 'card', mailcenter: 'mail', mail: 'template', health: 'pulse', ai: 'spark', settings: 'sliders',
  matrix: 'matrix', planner: 'plan', sspdf: 'file', visits: 'globe', ecosystem: 'network',
};

export const BrandMark = () => (
  <svg className="side-mark" viewBox="20 22 58 45" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1.600"><path d="m74.300 65.500-2-1.400M59.800 55.800l-5.600-3.600M41.800 43.800l-5.600-3.600M66 54l6 6-6 6-6-6zM48 42l6 6-6 6-6-6z" /></g>
    <path className="side-mark-gold" d="m30 29.400 6.600 6.600-6.600 6.600-6.600-6.600z" />
  </svg>
);
