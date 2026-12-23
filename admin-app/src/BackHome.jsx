// رجوع ظاهر إلى الرئيسية في الأقسام التي بابها منها وليس لها بند في الشريط (القائمة الكاملة، المتوقفون)
import React from 'react';

export const HOME_AR = 'الرئيسية';
// يشير إلى بداية السطر: يمينًا في العربية
export const BackHome = () => <a className="back-home" href="#/leaders/overview"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>{HOME_AR}</a>;
