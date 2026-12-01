import type { ReactNode } from 'react';

/**
 * Public customer surfaces use a full-bleed shell (menu / QR entry).
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className="public-shell">{children}</div>;
}
