import Link from 'next/link';
import { ArrowRight, BookOpen, LayoutGrid, Radar } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';

export default function NotFoundPage() {
  return (
    <div data-theme="darkroom" className="flex min-h-screen flex-col bg-[#050914] text-[#EEF6F5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#070F1E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        Skip to main content
      </a>

      <header className="border-b border-[#14253B] bg-[#070F1E]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-[40px] items-center hover:opacity-90">
            <PrismMark size={24} variant="dark" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/geo-audit"
              className="inline-flex min-h-[40px] items-center rounded-full border border-white/15 bg-white/5 px-4 text-[13px] font-medium text-[#EBF4F3] hover:bg-white/10"
            >
              Free GEO Audit
            </Link>
            <Link
              href="/app"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#10F5A0] px-4 text-[13px] font-bold text-[#031510] hover:opacity-90"
            >
              Observatory
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <div className="rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3.5 py-1 font-mono text-[12px] font-semibold uppercase tracking-wider text-[#22D3EE]">
          HTTP 404 · Route Outside Spectrum
        </div>
        <h1 className="font-display mt-5 text-[clamp(2rem,4vw,3rem)] font-bold tracking-[-0.025em] text-white">
          404 — Page Not Found
        </h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#A4C1CA]">
          The page or telemetry board you requested does not exist or has been moved. Jump straight back into PrismUV below.
        </p>

        <div className="mt-8 grid w-full max-w-xl gap-3 sm:grid-cols-2">
          <Link
            href="/"
            className="panel flex min-h-[48px] items-center justify-between px-4 py-3 text-left transition-colors hover:border-[#10F5A0]/50"
          >
            <span className="font-semibold text-white">PrismUV Home</span>
            <ArrowRight className="h-4 w-4 text-[#10F5A0]" />
          </Link>
          <Link
            href="/geo-audit"
            className="panel flex min-h-[48px] items-center justify-between px-4 py-3 text-left transition-colors hover:border-[#22D3EE]/50"
          >
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <Radar className="h-4 w-4 text-[#22D3EE]" />
              Live GEO Audit Tool
            </span>
            <ArrowRight className="h-4 w-4 text-[#22D3EE]" />
          </Link>
          <Link
            href="/docs"
            className="panel flex min-h-[48px] items-center justify-between px-4 py-3 text-left transition-colors hover:border-[#10F5A0]/50"
          >
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <BookOpen className="h-4 w-4 text-[#10F5A0]" />
              Docs &amp; 36 MCP Tools
            </span>
            <ArrowRight className="h-4 w-4 text-[#10F5A0]" />
          </Link>
          <Link
            href="/app"
            className="panel flex min-h-[48px] items-center justify-between px-4 py-3 text-left transition-colors hover:border-[#22D3EE]/50"
          >
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <LayoutGrid className="h-4 w-4 text-[#22D3EE]" />
              Fleet Command Console
            </span>
            <ArrowRight className="h-4 w-4 text-[#22D3EE]" />
          </Link>
        </div>
      </main>
    </div>
  );
}
