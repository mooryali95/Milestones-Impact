import { useEffect, useRef } from "react";
import { mountEcoHub } from "../lib/ecoHub";

// معيّن المنظومة في الترويسة: بلا كلمة، يتنفس بوهج هادئ. ضغطه يفتح لوحة أولها «أنت هنا» ثم الأدوات الأخرى.
// المعيّن واللوحة بمواصفة واحدة في الأدوات كلها، فيبنيهما lib/ecoHub.js (mountEcoHub) بالبنية نفسها التي في المخطِّط،
// وهذا المكوّن يركّبهما عند الدخول ويزيلهما عند الخروج وحده.
export default function EcoHub({ client, active }) {
  const host = useRef(null);
  useEffect(() => {
    if (!client || !active || !host.current) return undefined;
    const hub = mountEcoHub(host.current, client);
    return () => hub.destroy();
  }, [client, active]);
  return <div className="eco-host" ref={host} />;
}
