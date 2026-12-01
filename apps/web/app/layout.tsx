import type { ReactNode } from 'react';

import './globals.css';

/**
 * Root layout required by Next.js. Locale-specific html attrs live under `[locale]`.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
