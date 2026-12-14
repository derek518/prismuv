'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Braces,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCode2,
  Loader2,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface SchemaBlockSummary {
  index: number;
  valid_json: boolean;
  is_array_wrapped: boolean;
  has_context: boolean;
  types: string[];
  issues: string[];
  preview: string;
}

interface LiveSchemaCheckResult {
  url: string;
  http_status: number;
  title: string;
  canonical: string;
  schema_health_score: number;
  block_count: number;
  valid_block_count: number;
  array_wrapped_count: number;
  invalid_count: number;
  schema_types: string[];
  faq_question_count: number;
  image_object_count: number;
  blocks: SchemaBlockSummary[];
  warnings: string[];
}

const SAMPLE_HTML_ARRAY_BUG = `<!doctype html>
<html>
  <head>
    <title>Sample Utility</title>
    <script type="application/ld+json">[
      {"@context":"https://schema.org","@type":"SoftwareApplication","name":"Sample App","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}},
      {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Is it free?","acceptedAnswer":{"@type":"Answer","text":"Yes."}}]}
    ]</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"ImageObject","contentUrl":"https://example.com/shot.png"}</script>
  </head>
</html>`;

function collectTypesLocal(node: unknown, out: string[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectTypesLocal(item, out);
    return;
  }
  if (node && typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    const t = rec['@type'];
    if (typeof t === 'string' && t.trim() && !out.includes(t.trim())) out.push(t.trim());
    if (Array.isArray(t)) {
      for (const item of t) {
        if (typeof item === 'string' && item.trim() && !out.includes(item.trim())) out.push(item.trim());
      }
    }
    if ('@graph' in rec) collectTypesLocal(rec['@graph'], out);
  }
}

function iterEntityDictsLocal(node: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (Array.isArray(node)) {
    for (const item of node) out.push(...iterEntityDictsLocal(item));
  } else if (node && typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    out.push(rec);
    if ('@graph' in rec) out.push(...iterEntityDictsLocal(rec['@graph']));
  }
  return out;
}

function analyzeRawSnippetLocal(rawInput: string): LiveSchemaCheckResult {
  const matches: string[] = [];
  const scriptRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRe.exec(rawInput)) !== null) {
    if (m[1]?.trim()) matches.push(m[1].trim());
  }
  if (matches.length === 0 && rawInput.trim().startsWith('{')) matches.push(rawInput.trim());
  if (matches.length === 0 && rawInput.trim().startsWith('[')) matches.push(rawInput.trim());

  const blocks: SchemaBlockSummary[] = [];
  const allTypes: string[] = [];
  const warnings: string[] = [];
  let validCount = 0;
  let arrayWrapped = 0;
  let invalidCount = 0;
  let faqQuestions = 0;
  let imageObjects = 0;
  let hasRich = false;
  let hasOrg = false;
  let hasContextAll = true;

  matches.forEach((rawBlock, i) => {
    const types: string[] = [];
    const issues: string[] = [];
    let isArray = false;
    let hasContext = false;
    let validJson = false;
    try {
      const parsed = JSON.parse(rawBlock) as unknown;
      validJson = true;
      validCount += 1;
      if (Array.isArray(parsed)) {
        isArray = true;
        arrayWrapped += 1;
        issues.push('Top-level JSON array wrapping; split into one <script type="application/ld+json"> per entity.');
      }
      collectTypesLocal(parsed, types);
      for (const t of types) if (!allTypes.includes(t)) allTypes.push(t);
      const ents = iterEntityDictsLocal(parsed);
      hasContext = ents.some((e) => typeof e['@context'] === 'string' && String(e['@context']).toLowerCase().includes('schema.org'));
      if (!hasContext) {
        hasContextAll = false;
        issues.push('Missing @context: "https://schema.org".');
      }
      for (const ent of ents) {
        const rawT = ent['@type'];
        const tList = typeof rawT === 'string' ? [rawT] : Array.isArray(rawT) ? rawT.map(String) : [];
        for (const tn of tList) {
          if (['FAQPage', 'SoftwareApplication', 'WebApplication', 'Article', 'TechArticle', 'HowTo', 'Product'].includes(tn)) {
            hasRich = true;
          }
          if (['Organization', 'WebSite'].includes(tn)) hasOrg = true;
          if (tn === 'FAQPage') {
            const me = ent.mainEntity;
            if (Array.isArray(me) && me.length > 0) faqQuestions += me.length;
            else issues.push('FAQPage block is missing mainEntity Q&A entries.');
          }
          if ((tn === 'SoftwareApplication' || tn === 'WebApplication') && !('offers' in ent)) {
            issues.push(`${tn} is missing offers.price / priceCurrency.`);
          }
          if (tn === 'ImageObject') {
            imageObjects += 1;
            if (!ent.caption) issues.push('ImageObject is missing caption.');
            if (!ent.acquireLicensePage) issues.push('ImageObject is missing acquireLicensePage linking to /press.');
          }
          if (tn === 'Dataset' && !ent.license) {
            issues.push('Dataset is missing license URL.');
          }
        }
      }
    } catch (err) {
      invalidCount += 1;
      hasContextAll = false;
      issues.push(`Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}`);
    }
    for (const iss of issues) if (!warnings.includes(iss)) warnings.push(iss);
    blocks.push({
      index: i + 1,
      valid_json: validJson,
      is_array_wrapped: isArray,
      has_context: hasContext,
      types,
      issues,
      preview: rawBlock.slice(0, 260),
    });
  });

  if (blocks.length === 0) warnings.push('Zero <script type="application/ld+json"> blocks or JSON-LD payloads detected.');
  let score = 0;
  if (validCount > 0) score += 30;
  if (validCount > 0 && arrayWrapped === 0) score += 20;
  if (validCount > 0 && hasContextAll) score += 15;
  if (hasRich) score += 15;
  if (faqQuestions >= 3) score += 10;
  else if (faqQuestions >= 1) score += 5;
  if (hasOrg || imageObjects >= 1) score += 10;

  return {
    url: 'Pasted HTML / JSON-LD snippet',
    http_status: 200,
    title: '',
    canonical: '',
    schema_health_score: Math.min(100, score),
    block_count: blocks.length,
    valid_block_count: validCount,
    array_wrapped_count: arrayWrapped,
    invalid_count: invalidCount,
    schema_types: allTypes,
    faq_question_count: faqQuestions,
    image_object_count: imageObjects,
    blocks,
    warnings,
  };
}

export function SchemaCheckerClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [mode, setMode] = useState<'url' | 'paste' | 'generate'>('url');
  const [urlInput, setUrlInput] = useState('https://prismuv.com/geo-audit');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [liveResult, setLiveResult] = useState<LiveSchemaCheckResult | null>(null);
  const [rawPaste, setRawPaste] = useState(SAMPLE_HTML_ARRAY_BUG);

  // Schema Generator state
  const [genName, setGenName] = useState('PrismUV GEO Toolkit');
  const [genDomain, setGenDomain] = useState('https://prismuv.com');
  const [genPrice, setGenPrice] = useState('0');
  const [genEmail, setGenEmail] = useState('hello@prismuv.com');
  const [genShotUrl, setGenShotUrl] = useState('https://prismuv.com/press/prismuv-geo-audit.png');
  const [genFaqQ, setGenFaqQ] = useState('Does wrapping JSON-LD schemas in a JSON array hurt AI search visibility?');
  const [genFaqA, setGenFaqA] = useState('Standalone script tags for each Schema.org entity ensure lightweight LLM and search extractors parse every node cleanly.');
  const [copiedGen, setCopiedGen] = useState(false);

  const pasteResult = useMemo(() => analyzeRawSnippetLocal(rawPaste), [rawPaste]);

  const generatedScripts = useMemo(() => {
    const cleanBase = (genDomain.trim() || 'https://example.com').replace(/\/+$/, '');
    const appObj = {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: genName.trim() || 'Web Utility',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web',
      url: cleanBase,
      offers: { '@type': 'Offer', price: genPrice.trim() || '0', priceCurrency: 'USD' },
    };
    const orgObj = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: genName.trim() || 'Organization',
      url: cleanBase,
      email: genEmail.trim() || 'hello@example.com',
    };
    const faqObj = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: genFaqQ.trim() || 'How does it work?',
          acceptedAnswer: { '@type': 'Answer', text: genFaqA.trim() || 'Runs server-side without array wrapping.' },
        },
      ],
    };
    const imgObj = {
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      contentUrl: genShotUrl.trim() || `${cleanBase}/press/screenshot.png`,
      width: 1280,
      height: 720,
      caption: `${genName.trim() || 'Product'} live product screenshot`,
      acquireLicensePage: `${cleanBase}/press`,
    };
    return [appObj, orgObj, faqObj, imgObj]
      .map((obj) => `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2)}\n</script>`)
      .join('\n\n');
  }, [genDomain, genEmail, genFaqA, genFaqQ, genName, genPrice, genShotUrl]);

  const runLiveScan = async (overrideUrl?: string, isSample = false) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setError(tr('Enter a public https:// URL to scan.', '请输入公开可访问的 https:// 网址。'));
      return;
    }
    if (overrideUrl) setUrlInput(overrideUrl);
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/v1/public/schema-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.detail || `Schema check failed (HTTP ${resp.status})`);
      setLiveResult(data as LiveSchemaCheckResult);
      trackPublicEvent('public_schema_check_run', {
        score: data.schema_health_score,
        array_wrapped: data.array_wrapped_count,
        is_sample: isSample,
      });
      trackPublicEvent('tool_run_success', {
        tool: 'schema-checker',
        score: data.schema_health_score,
        is_sample: isSample,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Unable to scan URL schemas.', '暂时无法解析目标网页 Schema。'));
    } finally {
      setLoading(false);
    }
  };

  const activeReport = mode === 'url' ? liveResult : mode === 'paste' ? pasteResult : null;

  const copyGenerated = () => {
    navigator.clipboard?.writeText(generatedScripts);
    setCopiedGen(true);
    trackPublicEvent('copy_geo_schema', { source: 'schema_checker_generator' });
    trackPublicEvent('tool_run_success', { tool: 'schema-checker', mode: 'generate', is_sample: false });
    setTimeout(() => setCopiedGen(false), 1800);
  };

  return (
    <PublicDarkShell activePath="/schema-checker" ctaSource="schema_checker">
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Braces className="h-3.5 w-3.5" />
          <span>{tr('Free JSON-LD Validator & GEO Markup Generator · Zero Login', '免费 JSON-LD Schema 体检与生成器 · 免登录实时验证')}</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('JSON-LD Schema Checker & Standalone GEO Markup Generator', 'JSON-LD Schema 结构化体检器与 GEO 独立标签生成器')}
          </h1>
          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Catch JSON-LD array wrapping, missing @context properties, empty FAQPage mainEntity nodes, and uncaptioned ImageObject blocks before AI search crawlers parse your HTML. Switch below between live URL inspection, instant HTML paste validation, and standalone <script> tag generation.',
              '实时检测网页 SSR HTML 是否存在 JSON-LD 数组包裹陷阱、缺失 @context、空 FAQPage 或缺版权归属的 ImageObject。支持在线 URL 抓取、源码粘贴秒级检测以及标准独立 JSON-LD 一键生成。'
            )}
          </p>
        </div>

        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-[#14253B] pb-4">
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                mode === 'url' ? 'bg-[#10F5A0] text-[#031510]' : 'border border-white/15 bg-white/5 text-[#CFE0E5] hover:bg-white/10'
              }`}
            >
              {tr('1. Live URL Scan', '1. 线上 URL 扫描')}
            </button>
            <button
              type="button"
              onClick={() => setMode('paste')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                mode === 'paste' ? 'bg-[#10F5A0] text-[#031510]' : 'border border-white/15 bg-white/5 text-[#CFE0E5] hover:bg-white/10'
              }`}
            >
              {tr('2. Paste HTML / JSON-LD (<16ms)', '2. 粘贴 HTML / JSON-LD 秒检')}
            </button>
            <button
              type="button"
              onClick={() => setMode('generate')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                mode === 'generate' ? 'bg-[#10F5A0] text-[#031510]' : 'border border-white/15 bg-white/5 text-[#CFE0E5] hover:bg-white/10'
              }`}
            >
              {tr('3. GEO Schema Generator', '3. 独立 Schema 生成器')}
            </button>
          </div>

          {mode === 'url' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLiveScan();
                }}
                className="flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7FA0AC]" />
                  <label htmlFor="schema-url-input" className="sr-only">
                    {tr('URL to inspect JSON-LD schemas', '待检测的页面 URL')}
                  </label>
                  <input
                    id="schema-url-input"
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://your-site.com/tools/example"
                    className="min-h-[46px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] pl-10 pr-4 font-mono text-[13.5px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>
                <button type="submit" disabled={loading} className="btn-emerald min-h-[46px] shrink-0 px-5 text-[13.5px] font-bold">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCode2 className="h-4 w-4" />}
                  {loading ? tr('Inspecting Schemas...', '正在解析 JSON-LD...') : tr('Inspect Page Schemas', '立即检测 Schema')}
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#8FB0BA]">
                <span>{tr('Quick presets:', '快速示例：')}</span>
                {['https://prismuv.com/geo-audit', 'https://prismuv.com', 'https://prismuv.com/press'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void runLiveScan(sample, true)}
                    className="min-h-[28px] rounded border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[11.5px] text-[#CFE0E5] hover:border-[#10F5A0]/50 hover:text-white"
                  >
                    {sample.replace('https://prismuv.com', '') || '/'}
                  </button>
                ))}
              </div>
              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
                  {error}
                </div>
              )}
            </div>
          )}

          {mode === 'paste' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="schema-paste-box" className="text-[13px] font-semibold text-white">
                  {tr('Paste page HTML or JSON-LD snippet (instant local audit)', '粘贴网页源码或 JSON-LD 块（本地零上传即时体检）')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setRawPaste(SAMPLE_HTML_ARRAY_BUG);
                    trackPublicEvent('tool_run_success', { tool: 'schema-checker', mode: 'paste', is_sample: true });
                  }}
                  className="min-h-[28px] rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11.5px] text-[#FBBF24] hover:bg-white/10"
                >
                  {tr('Load Array-Wrapping Anti-Pattern Sample', '载入典型数组包裹反例')}
                </button>
              </div>
              <textarea
                id="schema-paste-box"
                rows={8}
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                className="w-full rounded-lg border border-[#1E3A58] bg-[#050C17] p-3.5 font-mono text-[12px] leading-relaxed text-[#DCEAEB] outline-none focus:border-[#10F5A0]"
              />
            </div>
          )}

          {mode === 'generate' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="min-w-0 space-y-3 lg:col-span-5">
                <div>
                  <label htmlFor="gen-name" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">Brand / Product Name</label>
                  <input id="gen-name" value={genName} onChange={(e) => setGenName(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 text-[13px] text-white outline-none focus:border-[#10F5A0]" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="gen-domain" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">Canonical Origin</label>
                    <input id="gen-domain" value={genDomain} onChange={(e) => setGenDomain(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[12.5px] text-white outline-none focus:border-[#10F5A0]" />
                  </div>
                  <div>
                    <label htmlFor="gen-price" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">Offer Price (USD)</label>
                    <input id="gen-price" value={genPrice} onChange={(e) => setGenPrice(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[12.5px] text-white outline-none focus:border-[#10F5A0]" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="gen-email" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">Support Email</label>
                    <input id="gen-email" value={genEmail} onChange={(e) => setGenEmail(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[12.5px] text-white outline-none focus:border-[#10F5A0]" />
                  </div>
                  <div>
                    <label htmlFor="gen-shot" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">1280x720 Screenshot URL</label>
                    <input id="gen-shot" value={genShotUrl} onChange={(e) => setGenShotUrl(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[12px] text-white outline-none focus:border-[#10F5A0]" />
                  </div>
                </div>
                <div>
                  <label htmlFor="gen-faqq" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">FAQ Question #1</label>
                  <input id="gen-faqq" value={genFaqQ} onChange={(e) => setGenFaqQ(e.target.value)} className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 text-[13px] text-white outline-none focus:border-[#10F5A0]" />
                </div>
                <div>
                  <label htmlFor="gen-faqa" className="mb-1 block text-[12px] font-medium text-[#9CB7C0]">FAQ Answer #1</label>
                  <textarea id="gen-faqa" rows={2} value={genFaqA} onChange={(e) => setGenFaqA(e.target.value)} className="w-full rounded-lg border border-[#1E3A58] bg-[#050C17] p-2.5 text-[13px] text-white outline-none focus:border-[#10F5A0]" />
                </div>
              </div>
              <div className="min-w-0 space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[#10F5A0]">
                    <Code2 className="h-3.5 w-3.5" />
                    4 Standalone &lt;script type=&quot;application/ld+json&quot;&gt; Tags
                  </span>
                  <button type="button" onClick={copyGenerated} className="btn-secondary px-3 py-1 text-[12px]">
                    {copiedGen ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedGen ? tr('Copied ✓', '已复制 ✓') : tr('Copy All 4 Tags', '一键复制全部 4 个标签')}
                  </button>
                </div>
                <pre className="max-h-[380px] overflow-auto rounded-lg border border-[#1E3A58] bg-[#040914] p-4 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
                  {generatedScripts}
                </pre>
              </div>
            </div>
          )}

          {activeReport && (
            <div className="space-y-4 border-t border-[#14253B] pt-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border border-[#18314D] bg-[#060E1C] p-3.5">
                  <div className="text-[11.5px] text-[#8FB0BA]">{tr('Schema Health Score', 'Schema 健康度')}</div>
                  <div className={`tabular mt-1 font-mono text-2xl font-bold ${activeReport.schema_health_score >= 85 ? 'text-[#10F5A0]' : 'text-[#FBBF24]'}`}>
                    {activeReport.schema_health_score}/100
                  </div>
                </div>
                <div className="rounded-lg border border-[#18314D] bg-[#060E1C] p-3.5">
                  <div className="text-[11.5px] text-[#8FB0BA]">{tr('JSON-LD Script Tags', 'JSON-LD 标签块数')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-white">{activeReport.block_count}</div>
                </div>
                <div className="rounded-lg border border-[#18314D] bg-[#060E1C] p-3.5">
                  <div className="text-[11.5px] text-[#8FB0BA]">{tr('Array-Wrapped Blocks', '数组包裹警告')}</div>
                  <div className={`tabular mt-1 font-mono text-2xl font-bold ${activeReport.array_wrapped_count === 0 ? 'text-[#10F5A0]' : 'text-rose-400'}`}>
                    {activeReport.array_wrapped_count}
                  </div>
                </div>
                <div className="rounded-lg border border-[#18314D] bg-[#060E1C] p-3.5">
                  <div className="text-[11.5px] text-[#8FB0BA]">{tr('FAQPage Q&As', 'FAQPage 问答条数')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-[#22D3EE]">{activeReport.faq_question_count}</div>
                </div>
                <div className="rounded-lg border border-[#18314D] bg-[#060E1C] p-3.5">
                  <div className="text-[11.5px] text-[#8FB0BA]">{tr('ImageObject Nodes', 'ImageObject 数量')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-white">{activeReport.image_object_count}</div>
                </div>
              </div>

              {activeReport.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#FBBF24]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{tr('Actionable Schema Warnings Detected', '发现需要修复的结构化数据问题')}</span>
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-[13px] text-[#FDE68A]">
                    {activeReport.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                {activeReport.blocks.map((blk) => (
                  <div key={blk.index} className="min-w-0 rounded-lg border border-[#18314D] bg-[#060E1C] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold text-white">
                        Block #{blk.index}: {blk.types.join(', ') || 'Unknown Type'}
                      </span>
                      {blk.issues.length === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-[#10F5A0]">
                          <CheckCircle2 className="h-3 w-3" /> Standalone Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                          <XCircle className="h-3 w-3" /> {blk.issues.length} issue(s)
                        </span>
                      )}
                    </div>
                    {blk.issues.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-amber-200">
                        {blk.issues.map((iss, idx) => (
                          <li key={idx}>{iss}</li>
                        ))}
                      </ul>
                    )}
                    <pre className="overflow-x-auto rounded bg-[#030710] p-2.5 font-mono text-[11px] text-[#9CB7C0]">
                      {blk.preview}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('JSON-LD Schema & GEO Structured Data FAQ', 'JSON-LD Schema 与 GEO 结构化常见问题')}
        faqs={faqs}
      />

      <section className="panel border-t-2 border-t-[#10F5A0] flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-display flex items-center gap-2 text-[1.3rem] font-bold text-white">
            <Sparkles className="h-4 w-4 text-[#10F5A0]" />
            <span>{tr('Automate 50-Page Sitemap & Schema Monitoring', '全站 50 页 Sitemap 批量体检与 GEO 监控')}</span>
          </h2>
          <p className="mt-1 max-w-[64ch] text-[14px] text-[#9CB7C0]">
            {tr(
              'Connect your domain to PrismUV or install prismuv-mcp in Cursor/Claude Code to flag missing FAQPage schemas across every deploy automatically.',
              '接入 PrismUV 免费工作区或挂载 36 工具 MCP，每次发版自动扫描缺失 Schema 的内页。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/geo-audit" className="btn-emerald">
            {tr('Run Full 4-Pillar GEO Audit', '运行完整 4 维度 GEO 体检')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/mcp" className="btn-secondary">
            {tr('Explore 36 MCP Tools', '查看 36 项 MCP 工具')}
          </Link>
        </div>
      </section>
    </PublicDarkShell>
  );
}
