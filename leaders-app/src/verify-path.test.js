// رابط التحقق: أي صيغة مسار مدعومة تملأ الخانة بالرقم وحده (ظهر «CERT/MI-...» على الإنتاج)
import { describe, expect, it } from 'vitest';
import { serialFromPathname } from './screens/Verify.jsx';

describe('serialFromPathname', () => {
  it.each([
    ['/v/MI-LDR-2026-7K3QX9', 'MI-LDR-2026-7K3QX9'],
    ['/v/mi-ldr-2026-7k3qx9', 'MI-LDR-2026-7K3QX9'],
    ['/v/cert/MI-LDR-2026-7K3QX9', 'MI-LDR-2026-7K3QX9'],
    ['/v/CERT/mi-ldr-2026-7k3qx9/', 'MI-LDR-2026-7K3QX9'],
    ['/v/certificate/MI-1', 'MI-1'],
    ['/v/MI-1/', 'MI-1'],
    ['/v/%20MI-1%20', 'MI-1'],
    ['/v', ''],
    ['/v/', ''],
    ['/v/cert', ''],
    ['/v/cert/', ''],
  ])('%s → %s', (p, want) => expect(serialFromPathname(p)).toBe(want));
});
