import { useCallback, useEffect, useRef, useState } from "react";
import { B } from "../lib/theme";
import { hubCross, hubJoin, hubState, hubVisible, toolNote } from "../lib/ecoHub";

// معيّن المنظومة في الترويسة: بلا كلمة، يتنفس بوهج هادئ. ضغطه يفتح لوحة بالأدوات الأخرى.
export default function EcoHub({ client, active }) {
  const [eco, setEco] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const root = useRef(null);
  const door = useRef(null);

  useEffect(() => {
    setEco(null); setOpen(false);
    if (!client || !active) return undefined;
    let live = true;
    hubState(client).then((s) => { if (live && hubVisible(s)) setEco(s); });
    return () => { live = false; };
  }, [client, active]);

  const close = useCallback(() => { setOpen(false); setErr(""); door.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => { if (e.key === "Escape") close(); };
    const out = (e) => { if (root.current && !root.current.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [open, close]);

  if (!eco) return null;

  const join = async () => {
    setBusy("join"); setErr("");
    const s = await hubJoin(client);
    setBusy("");
    if (hubVisible(s)) setEco(s); else setErr(s?.message || "تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل");
  };
  const cross = async (a) => {
    setBusy(a.key); setErr("");
    const r = await hubCross(client, a);
    setBusy("");
    if (r.ok) setOpen(false); else setErr(r.message);
  };

  // العبور جارٍ: وهج المعيّن ينبض بلا كلمة، والنص للقارئ الآلي وحده
  const crossing = !!busy && busy !== "join";

  return (
    <div className="relative" ref={root}>
      <button type="button" ref={door} className={"eco-door" + (crossing ? " is-crossing" : "")} aria-label="المنظومة" title="المنظومة" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setErr(""); setOpen((o) => !o); }}><i aria-hidden="true" style={{ background: B.gold }} /></button>
      {open && (
        <div role="dialog" aria-label="منظومة Milestone Impact" className="eco-panel absolute top-full right-0 mt-2 z-30 overflow-hidden"
          style={{ background: B.petrol, color: "#F4EFE4", minWidth: 280, borderRadius: 4, boxShadow: `0 0 0 1px ${B.gold}66, 0 24px 48px -20px rgba(6,19,24,.7)` }}>
          <div className="px-4 pt-4 pb-3 flex items-center gap-2.5" style={{ borderBottom: "1px solid rgba(244,239,228,.12)" }}>
            <i aria-hidden="true" style={{ width: 8, height: 8, rotate: "45deg", background: B.gold, display: "inline-block" }} />
            <span lang="en" dir="ltr" style={{ fontSize: 11, letterSpacing: ".24em", textTransform: "uppercase", color: "#C9D3D8" }}>Milestone Impact</span>
          </div>
          {eco.member ? (
            <ul className="m-0 p-0 list-none">
              {eco.apps.map((a) => {
                const body = (<>
                  <span className="block text-sm font-bold" {...(a.latin ? { lang: "en", dir: "ltr", style: { textAlign: "right" } } : {})}>{a.name}</span>
                  <span className="block text-xs mt-0.5" style={{ color: a.open ? "#C9D3D8" : "#8FA0A8" }}>{toolNote(a)}</span>
                </>);
                const cls = "eco-row block w-full text-right px-4 py-3";
                return (
                  <li key={a.key} style={{ borderBottom: "1px solid rgba(244,239,228,.08)" }}>
                    {!a.open ? <div className={cls} aria-disabled="true" style={{ opacity: 0.6 }}>{body}</div>
                      : a.cross ? <button type="button" className={cls} disabled={!!busy} onClick={() => cross(a)}>{body}</button>
                        : <a className={cls} href={a.url} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }}>{body}</a>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-4 py-4">
              <p className="m-0 text-sm" style={{ lineHeight: 1.9, color: "#C9D3D8" }}>حسابك واحد في أدوات Milestone Impact كلها. ادخل المنظومة لتنتقل بينها بلا تسجيل دخول جديد.</p>
              <button type="button" onClick={join} disabled={!!busy} className="mt-3 text-sm font-bold px-4 py-2"
                style={{ background: B.gold, color: B.petrol, borderRadius: 2, minHeight: 44, opacity: busy ? 0.6 : 1 }}>{busy === "join" ? "جارٍ الدخول" : "ادخل المنظومة"}</button>
            </div>
          )}
          <span role="status" className="sr-only">{crossing ? "جارٍ العبور" : ""}</span>
          {err && <p role="alert" className="m-0 px-4 py-3 text-xs" style={{ color: "#F0C9A0" }}>{err}</p>}
        </div>
      )}
    </div>
  );
}
