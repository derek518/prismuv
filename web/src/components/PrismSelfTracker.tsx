'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';

/**
 * Loads PrismUV's own pre-configured single-file SDK (/s/prismuv/prismuv.js)
 * across public pages and auth flows while excluding internal dashboard routes.
 */
export function PrismSelfTracker() {
  const pathname = usePathname() || '/';
  if (pathname.startsWith('/app')) return null;

  return (
    <Script
      id="prismuv-self-tracker"
      src="/s/prismuv/prismuv.js"
      strategy="afterInteractive"
      data-prism-self="1"
      data-release="v3.1.0"
      data-exclude="/app,/app/*"
    />
  );
}
