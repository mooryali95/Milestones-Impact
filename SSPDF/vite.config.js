import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // decisionScreens.jsx يستورد وثائق الهوية من جذر المستودع (src/lib/brand)، وتلك تستورد html-to-image وjspdf.
  // Node يبحث عنهما صعودًا من مجلد الملف المستورِد فلا يصل إلى SSPDF/node_modules، وبناء mi-sspdf يثبّت تبعيات هذا المجلد وحده.
  // dedupe يحلّهما من هنا. يُحذف مع الاستيراد عند فصل SSPDF في مستودعه (docs/ops/2026-11-29-فصل-sspdf-v1.md).
  resolve: { dedupe: ["html-to-image", "jspdf"] },
});
