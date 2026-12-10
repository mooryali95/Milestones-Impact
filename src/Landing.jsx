import React from "react";
import { ImpactMatrixLogo, ImpactMatrixSymbol } from "../shared/brand/ImpactMatrixMark.jsx";
import { MasterLink } from "../shared/brand/MasterLink.jsx";
import masterLogo from "./assets/brand/milestone-impact-inverted.svg";
import { SITES } from '../supabase/functions/_shared/sites.js';
import { LEGAL } from './config/constants';

export default function Landing({ onRegister, onResume, onAdmin, OPERATIONS }) {
  return (
    <><style>{`
/* LANDING PAGE — Luxury Editorial */
.lp *,.lp *::before,.lp *::after{box-sizing:border-box;margin:0;padding:0;}
.lp{font-family:var(--font-ar);direction:rtl;background:#0D0D0F;color:#E8E2D9;overflow-x:hidden;}
/* ══ TOP NAV — رابط العودة للبراند الأم ══ */
.lp-topnav{position:fixed;top:0;left:0;right:0;z-index:50;display:flex;align-items:center;justify-content:space-between;padding:0.9rem 1.6rem;background:rgba(13,13,15,.85);}
.lp-topnav-brand{white-space:nowrap;display:flex;align-items:center;gap:.55rem;text-decoration:none;color:rgba(232,226,217,.85);font-family:var(--font-ar);font-size:.95rem;transition:color .3s;}
.lp-topnav-brand .mx-symbol{display:block;width:24px;height:24px;flex:none;}
.lp-topnav-brand .mx-symbol svg{display:block;width:100%;height:100%;}
.lp-topnav-links{display:flex;align-items:center;gap:.6rem;}
/* العلامة المؤيَّدة: فاصل رفيع ثم شعار المنظومة الأم صغيرًا في آخر الشريط (shared/brand/MasterLink.jsx)، ولا يظهر دون الحاسوب */
.lp-topnav-master{display:inline-flex;align-items:center;gap:.6rem;flex:none;}
.lp-topnav-sep{width:1px;height:22px;background:rgba(232,226,217,.2);}
.lp-topnav-master .topbar-mi{display:inline-flex;}
.lp-topnav-master .topbar-mi img{display:block;height:22px;width:auto;}
@media(max-width:1023px){.lp-topnav-master{display:none;}}
/* الهاتف الضيق: الرمز والاسم والزران في سطر واحد بلا تلاصق ولا خروج عن الحافة */
.lp-topnav{gap:.75rem;}
@media(max-width:420px){.lp-topnav{padding-inline:1rem;gap:.5rem;}.lp-topnav-links{gap:.4rem;}.lp-topnav-home{padding:.45rem .6rem;}}
.lp-topnav-home{display:flex;align-items:center;gap:.45rem;text-decoration:none;padding:.45rem 1rem;border:1px solid rgba(107,157,173,.4);border-radius: 2px;color:#6B9DAD;font-family:var(--font-ar);font-size:.78rem;font-weight:500;letter-spacing:.5px;white-space:nowrap;transition:all .3s;}
.lp-topnav-home:hover{border-color:#2A6478;background:rgba(20,73,94,.1);color:#8BBCC8;}
.lp-hero{padding-top:5rem;}
.lp-hero{min-height:100vh;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6rem 2rem 7rem;overflow:hidden;}
.lp-hero-bg{position:absolute;inset:0;z-index:0;background:#0D0D0F;}
.lp-hero-grid{position:absolute;inset:0;z-index:1;opacity:.06;background-image:linear-gradient(rgba(169,122,46,.8) 1px,transparent 1px),linear-gradient(90deg,rgba(169,122,46,.8) 1px,transparent 1px);background-size:60px 60px;}
.lp-hero-glow{position:absolute;width:600px;height:600px;border-radius:50%;background:none;top:50%;left:50%;transform:translate(-50%,-55%);z-index:1;pointer-events:none;}
.lp-hero-content{position:relative;z-index:2;text-align:center;max-width:780px;}
.lp-hero-logo{margin-bottom:1.8rem;display:flex;justify-content:center;}
.lp-hero-logo .mx-logo{display:block;width:min(380px,100%);}
.lp-hero-logo .mx-logo svg{display:block;width:100%;height:auto;}
.lp-hero-title{font-family:var(--font-ar);font-size:clamp(2.8rem,7vw,5rem);font-weight:700;line-height:1.1;margin-bottom:.6rem;background:#E8E2D9;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;}
.lp-hero-sub{font-size:clamp(.9rem,2vw,1.1rem);color:rgba(232,226,217,.55);line-height:1.8;max-width:520px;margin:0 auto 2.8rem;font-weight:300;}
.lp-hero-line{width:1px;height:50px;background:#C79A4B;margin:0 auto 2.8rem;}
.lp-hero-actions{display:flex;gap:1rem;justify-content:center;flex-wrap:wrap;}
.lp-btn-primary{padding:.85rem 2.2rem;border-radius: 2px;border:1px solid #C79A4B;background:#C79A4B;color:#0D0D0F;font-family:var(--font-ar);font-size:.9rem;font-weight:700;cursor:pointer;letter-spacing:1px;transition:all .3s;position:relative;overflow:hidden;}
.lp-btn-primary::after{content:'';position:absolute;inset:0;background:transparent;transform:translateX(-100%);transition:transform .5s;}
.lp-btn-primary:hover::after{transform:translateX(100%);}
.lp-btn-primary:hover{transform:translateY(-2px);}
.lp-btn-ghost{padding:.85rem 2.2rem;border-radius: 2px;border:1px solid rgba(107,157,173,.35);background:transparent;color:#6B9DAD;font-family:var(--font-ar);font-size:.9rem;font-weight:500;cursor:pointer;letter-spacing:1px;transition:all .3s;}
.lp-btn-ghost:hover{border-color:#6B9DAD;background:rgba(107,157,173,.08);transform:translateY(-2px);}
.lp-btn-admin{display:block;margin:1.5rem auto 0;background:none;border:none;color:rgba(232,226,217,.55);font-family:var(--font-ar);font-size:.72rem;cursor:pointer;letter-spacing:2px;transition:color .3s;}
.lp-btn-admin:hover{color:rgba(232,226,217,.85);}
.lp-scroll-hint{pointer-events:none;position:absolute;bottom:2rem;left:50%;transform:translateX(-50%);z-index:2;display:flex;flex-direction:column;align-items:center;gap:.5rem;color:rgba(232,226,217,.55);font-size:.65rem;letter-spacing:2px;animation:lp-bounce 2s ease-in-out infinite;}
@keyframes lp-bounce{0%,100%{transform:translateX(-50%) translateY(0)}50%{transform:translateX(-50%) translateY(6px)}}
.lp-scroll-line{width:1px;height:30px;background:rgba(199,154,75,.5);}
.lp-divider{display:flex;align-items:center;gap:1.5rem;padding:0 2rem;max-width:900px;margin:0 auto;}
.lp-divider-line{flex:1;height:1px;background:transparent;}
.lp-divider-gem{color:#C79A4B;font-size:.8rem;}
.lp-section{padding:6rem 2rem;max-width:1100px;margin:0 auto;}
.lp-section-label{font-size:.62rem;letter-spacing:4px;text-transform:uppercase;color:#C79A4B;margin-bottom:.8rem;font-weight:600;}
.lp-section-title{font-family:var(--font-ar);font-size:clamp(1.8rem,4vw,2.8rem);font-weight:700;line-height:1.2;margin-bottom:1rem;color:#E8E2D9;}
.lp-section-body{font-size:1rem;color:rgba(232,226,217,.6);line-height:1.9;max-width:620px;font-weight:300;}
.lp-manifesto{background:#0A0A0C;padding:6rem 2rem;}
.lp-manifesto-inner{max-width:760px;margin:0 auto;text-align:center;}
.lp-manifesto-quote{font-family:var(--font-ar);font-size:clamp(1.2rem,3vw,1.9rem);color:#E8E2D9;line-height:1.9;margin-bottom:2rem;position:relative;padding:0 1rem;}
.lp-manifesto-quote::before{content:'"';position:absolute;right:-10px;top:-20px;font-size:5rem;color:#C79A4B20;font-family:var(--font-ar);line-height:1;}
.lp-manifesto-attr{font-size:.72rem;letter-spacing:3px;color:#C79A4B;text-transform:uppercase;}
.lp-tracks{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:rgba(199,154,75,.1);border:1px solid rgba(199,154,75,.1);border-radius: 2px;overflow:hidden;}
@media(max-width:700px){.lp-tracks{grid-template-columns:1fr 1fr;}}
.lp-track{padding:2rem 1.5rem;background:#0D0D0F;position:relative;overflow:hidden;transition:background .3s;}
.lp-track::before{content:'';position:absolute;top:0;right:0;width:3px;height:100%;}
/* درجات المسارات على الداكن — مشروحة عند مصفوفة المسارات في JSX أدناه.
   ثلاثة مواضع تحملها: هذه، ونقاط العمليات، والمصفوفة. تبقى متطابقة يدوياً. */
.lp-track-creation::before{background:#EFE7D8;}
.lp-track-innovation::before{background:#D9A85A;}
.lp-track-establishment::before{background:#8AA3A8;}
.lp-track-making::before{background:#A97A2E;}
.lp-track:hover{background:#111115;}
.lp-track-icon{font-size:1.4rem;margin-bottom:.8rem;}
.lp-track-name{font-family:var(--font-ar);font-size:1.2rem;font-weight:700;margin-bottom:.3rem;}
.lp-track-weight{font-size:2rem;font-weight:200;opacity:.12;position:absolute;top:1rem;left:1.5rem;font-family:var(--font-ar);}
.lp-track-desc{font-size:.75rem;color:rgba(232,226,217,.6);line-height:1.6;margin-bottom:.8rem;}
.lp-track-ops{display:flex;flex-direction:column;gap:.3rem;margin-top:.8rem;padding-top:.8rem;border-top:1px solid rgba(255,255,255,.05);}
.lp-track-op{font-size:.68rem;color:rgba(232,226,217,.6);padding:.2rem 0;display:flex;align-items:center;gap:.4rem;}
.lp-track-op::before{content:'';width:4px;height:4px;border-radius:50%;flex-shrink:0;}
.lp-track-creation .lp-track-op::before{background:#EFE7D8;}
.lp-track-innovation .lp-track-op::before{background:#D9A85A;}
.lp-track-establishment .lp-track-op::before{background:#8AA3A8;}
.lp-track-making .lp-track-op::before{background:#A97A2E;}
.lp-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:2rem;}
@media(max-width:700px){.lp-steps{grid-template-columns:1fr;}}
.lp-step{text-align:center;padding:2rem;}
.lp-step-num{width:56px;height:56px;border-radius:50%;border:1px solid rgba(199,154,75,.4);display:flex;align-items:center;justify-content:center;margin:0 auto 1.2rem;font-family:var(--font-ar);font-size:1.4rem;color:#C79A4B;position:relative;}
.lp-step-num::before{content:'';position:absolute;inset:-4px;border-radius:50%;border:1px solid rgba(199,154,75,.15);}
.lp-step-title{font-family:var(--font-ar);font-size:1.1rem;margin-bottom:.5rem;color:#E8E2D9;}
.lp-step-desc{font-size:.78rem;color:rgba(232,226,217,.6);line-height:1.7;}
.lp-cta-final{padding:8rem 2rem;text-align:center;background:#0D0D0F;position:relative;overflow:hidden;}
.lp-cta-final::before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(169,122,46,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(169,122,46,.04) 1px,transparent 1px);background-size:40px 40px;}
.lp-cta-final-inner{position:relative;z-index:1;}
.lp-cta-final-title{font-family:var(--font-ar);font-size:clamp(2rem,5vw,3.5rem);margin-bottom:.8rem;background:#E8E2D9;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;}
.lp-cta-final-sub{color:rgba(232,226,217,.6);font-size:.9rem;margin-bottom:2.5rem;letter-spacing:1px;}
.lp-footer{padding:2rem;border-top:1px solid rgba(199,154,75,.1);text-align:center;background:#0D0D0F;}
.lp-footer-text{font-size:.68rem;color:rgba(232,226,217,.55);letter-spacing:2px;line-height:2;}
.lp-footer-links{margin-top:.5rem;font-size:.75rem;color:rgba(232,226,217,.55);}
.lp-footer-links a{color:rgba(232,226,217,.8);}
@keyframes lp-fade-up{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}
.lp-a1{animation:lp-fade-up .9s ease both;}
.lp-a2{animation:lp-fade-up .9s .15s ease both;}
.lp-a3{animation:lp-fade-up .9s .3s ease both;}
.lp-a4{animation:lp-fade-up .9s .45s ease both;}
.lp-a5{animation:lp-fade-up .9s .6s ease both;}
    `}</style>
    <div className="lp">

      {/* ══ TOP NAV — العودة للبراند الأم ══ */}
      <nav className="lp-topnav">
        {/* العلامة الفرعية أولًا: رمز «مصفوفة التأثير» واسمها، والصفحة نفسها بيتها فلا رابط */}
        <span className="lp-topnav-brand">
          <ImpactMatrixSymbol onDark />
          <span>مصفوفة التأثير</span>
        </span>
        <div className="lp-topnav-links">
          <a className="lp-topnav-home" href={SITES.leaders}>للقادة ←</a>
          <a className="lp-topnav-home" href={SITES.mi}>المنظومة الأم ←</a>
          <span className="lp-topnav-master"><span className="lp-topnav-sep" aria-hidden="true" /><MasterLink src={masterLogo} href={SITES.mi} /></span>
        </div>
      </nav>

      {/* ══ HERO ══ */}
      <section className="lp-hero">
        <div className="lp-hero-bg"/>
        <div className="lp-hero-grid"/>
        <div className="lp-hero-glow"/>
        <div className="lp-hero-content">
          {/* شعار «مصفوفة التأثير» الأفقي الرسمي من brand/، ويحمل «by Milestone Impact» في داخله فلا يُكرر تحته */}
          <div className="lp-hero-logo lp-a2"><ImpactMatrixLogo /></div>
          <h1 className="lp-hero-title lp-a3">هندسة القيمة</h1>
          <p className="lp-hero-sub lp-a4">نموذج تحوّلي من ست عشرة عملية استراتيجية،<br/>يعمل على القيمة الكامنة في الإنسان، ويرسم لها مسارًا واضحًا نحو أثر يمكن قياسه</p>
          <div className="lp-hero-line lp-a4"/>
          <div className="lp-hero-actions lp-a5">
            <button className="lp-btn-primary" onClick={onRegister}>بدء الرحلة</button>
            <button className="lp-btn-ghost" onClick={onResume}>استئناف الجلسة</button>
          </div>
          <button className="lp-btn-admin" onClick={onAdmin}>⌘ دخول الإدارة</button>
        </div>
        <div className="lp-scroll-hint"><span>اكتشف</span><div className="lp-scroll-line"/></div>
      </section>

      {/* ══ MANIFESTO ══ */}
      <div className="lp-manifesto">
        <div className="lp-manifesto-inner">
          <div className="lp-section-label" style={{marginBottom:"1.5rem"}}>الفلسفة</div>
          <div className="lp-manifesto-quote">
            لا يعمل هذا النموذج على الفرد بوصفه موضوع تطوير،<br/>
            ولا على السوق بوصفه مجال ربح،<br/>
            بل على <span style={{color:"#C4A24E"}}>القيمة الكامنة داخل الإنسان</span>،<br/>
            وكيف تتحرك عبر الشبكات التي يصنعها
          </div>
          <div className="lp-manifesto-attr">Milestone Impact • الإطار الحاكم</div>
        </div>
      </div>

      {/* ══ TRACKS ══ */}
      <div style={{background:"#0A0A0C",padding:"6rem 0"}}>
        <div className="lp-section" style={{paddingTop:0,paddingBottom:"3rem"}}>
          <div className="lp-section-label">المنظومة</div>
          <h2 className="lp-section-title">أربعة مسارات تحريك</h2>
          <p className="lp-section-body" style={{marginBottom:"3rem"}}>ليست المسارات مراحل متتالية، بل حالات تشغيل تعمل في آن واحد، تتشابك ويؤثر بعضها في بعض</p>
        </div>
        <div style={{maxWidth:"1100px",margin:"0 auto",padding:"0 2rem 2rem"}}>
          <div className="lp-tracks">
            {/* ألوان مسارات صفحة الهبوط — رسمية، ومختلفة عن ألوان التطبيق
                عن قصد. أرضية هذه الصفحة #0D0D0F شبه سوداء، ودرجات الجرافيت
                التي يستعملها التطبيق (#0B272F ← #061318) تختفي عليها.
                والأربعة القديمة كانت تسقط في التباين هنا: 3.82 · 4.01 ·
                3.32 · 2.57، كلها دون 4.5. البديل أربع درجات رسمية تنازلية
                في الإضاءة: أدنى تباين 5.09، وأدنى ΔE بين زوجين 17.4 —
                تمييز أوسع مما في التطبيق (10.6)، وهو ما تتيحه هذه الأرضية.
                ويجب أن تبقى مطابقة لقواعد .lp-track-*::before أعلاه. */}
            {[
              {id:"creation",name:"التكوين",icon:"◈",color:"#EFE7D8",weight:19,desc:"استدعاء الإرث وتفكيك البنية البشرية",ops:OPERATIONS.creation.map(o=>o.nameAr)},
              {id:"innovation",name:"الإبداع",icon:"◉",color:"#D9A85A",weight:21,desc:"إعادة تعريف القيمة وإطار الإدراك",ops:OPERATIONS.innovation.map(o=>o.nameAr)},
              {id:"establishment",name:"الإنشاء",icon:"◆",color:"#8AA3A8",weight:47,desc:"تكوين الكيان ومنظومة الإنتاج",ops:OPERATIONS.establishment.map(o=>o.nameAr)},
              {id:"making",name:"التشكيل",icon:"◇",color:"#A97A2E",weight:13,desc:"الاندماج وإغلاق حلقة الأثر",ops:OPERATIONS.making.map(o=>o.nameAr)},
            ].map(t=>(
              <div key={t.id} className={`lp-track lp-track-${t.id}`}>
                <div className="lp-track-weight" aria-hidden="true">{t.weight}%</div>
                <div className="lp-track-icon" style={{color:t.color}}>{t.icon}</div>
                <div className="lp-track-name" style={{color:t.color}}>{t.name}</div>
                <div className="lp-track-desc">{t.desc}</div>
                <div className="lp-track-ops">{t.ops.map((op,i)=><div key={i} className="lp-track-op">{op}</div>)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ══ DIVIDER ══ */}
      <div style={{padding:"3rem 0",background:"#0A0A0C"}}>
        <div className="lp-divider"><div className="lp-divider-line"/><div className="lp-divider-gem">◈</div><div className="lp-divider-line"/></div>
      </div>

      {/* ══ HOW IT WORKS ══ */}
      <div style={{background:"#0D0D0F",padding:"6rem 2rem"}}>
        <div style={{maxWidth:"1100px",margin:"0 auto"}}>
          <div className="lp-section-label">المسار</div>
          <h2 className="lp-section-title" style={{marginBottom:"3rem"}}>ثلاث لحظات تحول</h2>
          <div className="lp-steps">
            {[
              {n:"١",title:"التسجيل والتوثيق",desc:"تسجيل البيانات والدخول إلى مصفوفة العمليات الست عشرة، حيث تُبنى كل عملية على ما سبقها"},
              {n:"٢",title:"التحليل والتخطيط",desc:"تحديد مواعيد كل عملية، وبناء الخريطة الزمنية مع تحليل ديموغرافي للشبكة البشرية المحيطة"},
              {n:"٣",title:"الأثر والتحول",desc:"إكمال الخطة التحوّلية واستلام التقرير الكامل: خطة واضحة، ومسار يمكن تتبعه"},
            ].map((s,i)=>(
              <div key={i} className="lp-step">
                <div className="lp-step-num">{s.n}</div>
                <div className="lp-step-title">{s.title}</div>
                <div className="lp-step-desc">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ══ CTA FINAL ══ */}
      <div className="lp-cta-final">
        <div className="lp-cta-final-inner">
          <div className="lp-section-label" style={{marginBottom:"1.2rem"}}>ابدأ الآن</div>
          <div className="lp-cta-final-title">القيمة الكامنة تنتظر</div>
          <div className="lp-cta-final-sub">ست عشرة عملية • مسار واحد • خطة يمكن تتبعها</div>
          <div style={{display:"flex",gap:"1rem",justifyContent:"center",flexWrap:"wrap"}}>
            <button className="lp-btn-primary" onClick={onRegister}>بدء الرحلة ←</button>
            <button className="lp-btn-ghost" onClick={onResume}>استئناف الجلسة</button>
          </div>
        </div>
      </div>

      {/* ══ FOOTER ══ */}
      <div className="lp-footer">
        <div className="lp-footer-text">
          MILESTONE IMPACT © {new Date().getFullYear()}<br/>
          جميع الحقوق محفوظة • لا يُسمح بإعادة النشر أو التوزيع
        </div>
        <div className="lp-footer-links">
          <a href={LEGAL.privacy}>سياسة الخصوصية</a> • <a href={LEGAL.terms}>شروط الخدمة</a>
        </div>
      </div>

    </div></>

  );
}
