'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { trackPublicEvent } from '@/components/PublicDarkShell';

export function TrackedDownloadLink({
  href,
  label,
  tool,
}: {
  href: string;
  label: string;
  tool: string;
}) {
  return (
    <a
      href={href}
      download
      onClick={() =>
        trackPublicEvent('tool_download_clicked', {
          tool,
          file: href,
          is_sample: false,
        })
      }
      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#10F5A0] px-5 py-2.5 text-[13.5px] font-bold text-[#031510] hover:opacity-90"
    >
      <Download className="h-4 w-4" />
      <span>{label}</span>
    </a>
  );
}
