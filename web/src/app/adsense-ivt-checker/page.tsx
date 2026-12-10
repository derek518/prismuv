import type { Metadata } from 'next';
import { AdsenseIvtCheckerClient } from '@/components/AdsenseIvtCheckerClient';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free AdSense IVT, ads.txt & Mediapartners-Google Checker',
  description:
    'Check your /ads.txt Google publisher ID, test whether Cloudflare WAF blocks Mediapartners-Google, and audit pre-bid IVT bot protection free.',
  alternates: {
    canonical: '/adsense-ivt-checker',
  },
  openGraph: {
    url: `${base}/adsense-ivt-checker`,
    type: 'website',
    title: 'Free AdSense IVT & Mediapartners-Google Checker · PrismUV',
    description:
      'Instant diagnostic for /ads.txt accuracy, ca-pub mismatches, Mediapartners-Google Cloudflare challenge blocks, and pre-bid invalid traffic defense.',
  },
};

const ADSENSE_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Why does blocking Mediapartners-Google in Cloudflare WAF or robots.txt hurt AdSense revenue?',
    qZh: '为什么 Cloudflare WAF 或 robots.txt 拦截 Mediapartners-Google 会导致 AdSense 单价下跌甚至违规？',
    aEn: '`Mediapartners-Google` is Google AdSense’s contextual page crawler. When security challenges or `robots.txt` rules return HTTP 403/503 or a JavaScript interstitial, AdSense cannot inspect page intent accurately, reducing RPM and risking policy warnings.',
    aZh: '`Mediapartners-Google` 负责解析网页上下文主题以匹配高单价广告；一旦被 WAF 质询页面或 `robots.txt` 拦截，广告相关性会明显下降并可能触发抓取受阻告警。',
  },
  {
    qEn: 'How can legacy WordPress ad-protection plugins accidentally hide AdSense for real visitors?',
    qZh: '为什么部分传统 WordPress 防恶意点击插件会把正常访客的广告全部隐藏？',
    aEn: 'When a WordPress site sits behind Cloudflare proxy, reading raw `REMOTE_ADDR` makes all visitors share a single Cloudflare edge IP. Counter-based PHP blockers trip immediately and block real humans, whereas PrismUV resolves trusted client IPs safely and shields headless bots using 3-layer telemetry.',
    aZh: '站长在前端挂载 Cloudflare CDN 后，若老插件直接读取服务器 `REMOTE_ADDR`，所有用户看起来都来自少数几个节点 IP，极易触发次数阈值并把全站广告关停；PrismUV 通过多层浏览器特征+可信边缘头隔离解决这一误杀陷阱。',
  },
  {
    qEn: 'What does Google TAG ID f08c47fec0942fa0 in ads.txt mean?',
    qZh: 'ads.txt 里的 f08c47fec0942fa0 认证码有什么用？',
    aEn: '`f08c47fec0942fa0` is Google’s official Trustworthy Accountability Group (TAG) certification ID for AdSense and Google Ad Manager. Missing it or mistyping your `pub-` ID causes ad buyers to skip inventory or flag ads.txt errors in Search/AdSense consoles.',
    aZh: '这是 Google 官方在广告供应链标准中注册的唯一认证编号；缺少该后缀或 `pub-` 编号与页面 `ca-pub-` 不一致会导致广告主停投并出现 AdSense `ads.txt` 警告。',
  },
  {
    qEn: 'How does PrismUV AdGuard protect AdSense without hurting page speed?',
    qZh: 'PrismUV 如何在 AdSense 加载前防刷量且不拖慢首屏加载？',
    aEn: 'The 3.9 KB deferred script evaluates WebDriver, honeypot, and datacenter ASN reputation via `/t/v` with a hard 300ms fail-open timeout. Only high-confidence bot bursts are suppressed in `balanced` or `strict` mode while normal humans pass undisturbed.',
    aZh: '约 3.9 KB 的异步脚本通过 `/t/v` 在 300ms 超时门限内完成判定：高置信机房与无头脚本在广告初始化前被拦截，正常人类或网络抖动严格放行（Fail-Open）。',
  },
];

export default function AdsenseIvtCheckerPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV Free AdSense IVT & ads.txt Checker',
    url: `${base}/adsense-ivt-checker`,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description:
      'Audit /ads.txt integrity, Mediapartners-Google Cloudflare WAF blocks, ca-pub HTML matching, and pre-bid IVT bot defense on any URL.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AdSense IVT Checker', item: `${base}/adsense-ivt-checker` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to Verify AdSense Readiness and Prevent Invalid Traffic (IVT)',
    step: [
      { '@type': 'HowToStep', position: 1, text: 'Enter your site URL to inspect /ads.txt syntax and verify Google TAG ID f08c47fec0942fa0.' },
      { '@type': 'HowToStep', position: 2, text: 'Probe live HTTP access using Mediapartners-Google to spot hidden Cloudflare challenges.' },
      { '@type': 'HowToStep', position: 3, text: 'Apply the generated WAF skip rule and 300ms Fail-Open AdGuard script or WordPress plugin.' },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: ADSENSE_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix="adsense-ivt" schemas={[webAppSchema, breadcrumbSchema, howToSchema, faqSchema]} />
      <AdsenseIvtCheckerClient faqs={ADSENSE_FAQS} />
    </>
  );
}
