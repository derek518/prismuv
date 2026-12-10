import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { OgPreviewClient } from '@/components/OgPreviewClient';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free Open Graph Preview & Social Meta Checker',
  description:
    'Inspect live Open Graph and Twitter Card metadata, preview X, LinkedIn, Slack & Discord link cards, and generate crisp HTML meta tags.',
  alternates: { canonical: '/og-preview' },
  openGraph: {
    url: `${base}/og-preview`,
    type: 'website',
    title: 'Free Open Graph Preview & Social Meta Checker · PrismUV',
    description:
      'Audit og:title, og:description, og:image, and twitter:card tags live before launching campaigns or community posts.',
  },
};

const OG_FAQS: PublicFaqItem[] = [
  {
    qEn: 'What Open Graph image dimensions work best across X, LinkedIn, and Slack?',
    qZh: 'X、LinkedIn 与 Slack 通用的最佳 og:image 图片尺寸是多少？',
    aEn: 'Use a 1200x630 pixel (1.91:1 aspect ratio) PNG or JPEG image served over HTTPS with explicit `og:image:width`, `og:image:height`, and `og:image:alt` tags. Keep critical headlines away from edge margins.',
    aZh: '通用标准尺寸是 `1200x630` 像素（1.91:1），推荐 PNG 或 JPG 格式并使用完整 `https://` 绝对路径，同时声明宽高和 alt 说明文字。',
  },
  {
    qEn: 'Why do Twitter / X cards sometimes show only a blank link instead of an image?',
    qZh: '为什么分享链接到 Twitter / X 时有时没有大图，只显示纯链接？',
    aEn: 'Common causes are missing `<meta name="twitter:card" content="summary_large_image" />`, using a relative path (`/card.png`) instead of an absolute HTTPS URL, returning SSR HTML without static meta tags, or blocking fetchers via CDN bot challenges.',
    aZh: '最常见四个原因：漏写了 `twitter:card`、用了相对路径没加域名、元信息由客户端 JS 动态插入（抓不到首屏）、或被 Cloudflare WAF 拦住了预览爬虫。',
  },
  {
    qEn: 'Does Open Graph metadata also help Google Search and AI search citations?',
    qZh: '规范的 Open Graph 标签对 Google 搜索与 AI 搜索引擎有帮助吗？',
    aEn: 'Yes. While OG tags primarily drive social CTR, clear `<title>`, canonical URLs, `og:title`, and JSON-LD `ImageObject` metadata give Google Discover and multimodal AI engines cleaner page-title and screenshot provenance.',
    aZh: '有直接增益。清晰统一的 `og:title`、规范链接及配合的 JSON-LD ImageObject，能帮助 Google Discover 与多模态 AI 更好理解网页图文主体。',
  },
  {
    qEn: 'Can social link previews use SVG images for og:image?',
    qZh: 'og:image 可以直接使用 SVG 矢量图片吗？',
    aEn: 'Avoid SVG files for `og:image`. Major unfurlers including X, LinkedIn, Facebook, and Discord ignore SVG social images and require raster PNG, JPEG, or WebP assets under 5 MB.',
    aZh: '不建议。X、LinkedIn、Discord 与多数社交软件默认不渲染 SVG 分享卡片，务必导出 PNG 或 JPG 位图。',
  },
  {
    qEn: 'Why did my Next.js App Router social card look outdated after deploying updates?',
    qZh: '更新网站文案和 og:image 后，为什么社交平台发链接还是显示旧封面？',
    aEn: 'Social platforms cache scraped cards for days (`7d` on LinkedIn). Update your OG image filename/version or re-scrape the link via X Card Validator / LinkedIn Post Inspector, and keep `Cache-Control` short on dynamic preview assets.',
    aZh: '社交平台通常对旧链接预览卡片强缓存数天，建议在更新主图时更换文件名版本号或调用官方缓存刷新检查器。',
  },
  {
    qEn: 'How can I check Open Graph tags alongside robots.txt and JSON-LD in one pass?',
    qZh: '能不能同时检查 Open Graph、JSON-LD 结构化数据和 AI 爬虫规则？',
    aEn: 'Run the exact same URL through `/geo-audit` and `/schema-checker` right after inspecting social previews here; all three tools are free without login.',
    aZh: '可以，紧接着在 `/geo-audit` 与 `/schema-checker` 免费跑一遍即可查清结构化数据与 AI 可见度全部指标。',
  },
  {
    qEn: 'What does twitter:card=summary vs summary_large_image change visually?',
    qZh: 'twitter:card 选 summary 与 summary_large_image 在显示上有什么差异？',
    aEn: '`summary` places a small square thumbnail beside the headline, whereas `summary_large_image` renders a full-width 1.91:1 hero banner above the title, typically earning higher feed click-through rates for product launches.',
    aZh: '`summary` 只在侧边放小方图，`summary_large_image` 会在标题上方铺满整张 1.91:1 横幅大图，新产品上线传播点击率高得多。',
  },
  {
    qEn: 'How does PrismUV fetch URLs safely inside /v1/public/og-check?',
    qZh: 'PrismUV 后端如何保证实时检测公开网址的安全性？',
    aEn: '`/v1/public/og-check` enforces DNS/IP validation rejecting localhost, loopback, and private RFC1918 networks on initial fetches and redirects before parsing initial SSR meta tags.',
    aZh: '`/v1/public/og-check` 在抓包和重定向每一跳都会做严格的公网 DNS/IP 合法性校验，坚决屏蔽内网回环探测并仅读取基础 SSR HTML 元标签。',
  },
];

export default function OgPreviewPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Free Open Graph Preview & Meta Checker',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    url: `${base}/og-preview`,
    description:
      'Live URL Open Graph and Twitter Card inspector simulating X, LinkedIn, Slack, and Discord embeds with copyable HTML tags.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Open Graph Preview', item: `${base}/og-preview` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: OG_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix="og-preview" schemas={[webAppSchema, breadcrumbSchema, faqSchema]} />
      <OgPreviewClient faqs={OG_FAQS} />
    </>
  );
}
