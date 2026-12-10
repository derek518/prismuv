import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { UtmBuilderClient } from '@/components/UtmBuilderClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free UTM Builder, Campaign URL Generator & Parser',
  description:
    'Build, sanitize, and parse Google Analytics & PrismUV UTM campaign URLs in seconds with presets, batch CSV export, and zero signup.',
  alternates: { canonical: '/utm-builder' },
  openGraph: {
    url: `${base}/utm-builder`,
    type: 'website',
    title: 'Free UTM Builder & Campaign URL Parser · PrismUV',
    description:
      'Generate lowercased UTM campaign links with presets, CSV export, and dirty parameter stripping completely inside your browser.',
  },
};

const UTM_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Which UTM parameters are essential vs optional?',
    qZh: '哪些 UTM 参数是必填核心，哪些属于选填细化项？',
    aEn: 'Always supply `utm_source`, `utm_medium`, and `utm_campaign` so analytics tools categorize the traffic platform, channel type, and campaign sprint accurately. Use `utm_content` and `utm_term` optionally for link placement A/B testing or paid keyword tracking.',
    aZh: '建议每次固定填写 `utm_source`、`utm_medium` 与 `utm_campaign` 三件套以归属平台、渠道和活动；`utm_content` 与 `utm_term` 可在需要区分按钮位置或竞价词时按需选填。',
  },
  {
    qEn: 'Should UTM values always be lowercase with hyphens instead of spaces?',
    qZh: '为什么强调 UTM 参数必须统一全小写并用连字符连接？',
    aEn: 'Analytics tools treat `Newsletter` and `newsletter` as two separate campaigns. Auto-lowercasing and converting spaces into hyphens preserves clean consolidated attribution reports.',
    aZh: '多数统计系统严格区分大小写，`Newsletter` 与 `newsletter` 会被拆成两行碎片数据；统一小写加连字符能让归因报表干干净净。',
  },
  {
    qEn: 'Can UTM parameters hurt SEO or cause duplicate indexing in Google?',
    qZh: '带 UTM 参数的链接会被 Google 当成重复页面而损害 SEO 吗？',
    aEn: 'Not when your landing pages render a parameter-free `<link rel="canonical">` tag and exclude parameterized URLs from `/sitemap.xml`. Google consolidates signals onto the clean canonical URL.',
    aZh: '只要落地页正确输出不带参数的 `<link rel="canonical">` 并且站点地图不包含带参链接，Google 会自动把权重归一化回原始规范 URL。',
  },
  {
    qEn: 'Should I ever put UTM parameters on internal website navigation links?',
    qZh: '网站内部导航或按钮需要加 UTM 参数吗？',
    aEn: 'No. Internal UTM links overwrite the visitor’s original external acquisition source (Google organic search, ChatGPT, or newsletter) right inside their active session.',
    aZh: '绝对不要给站内跳转挂 UTM，否则会覆盖掉用户最初从 Google、ChatGPT 或外部广告进站时的真实来源。',
  },
  {
    qEn: 'Does PrismUV measure UTM conversions without third-party cookies?',
    qZh: 'PrismUV 无需 Cookie 也能追踪 UTM 来源转化和净收入吗？',
    aEn: 'Yes. The 3.9 KB `prismuv.js` script reads landing UTM parameters automatically, separates clean humans from automated click bots, and attributes Stripe/Creem webhooks via `prism_vid`.',
    aZh: '可以，3.9 KB 脚本会在首屏自动记录进站 UTM 参数、过滤刷量机房流量，并通过 `prism_vid` 联动统计净付费 RPV。',
  },
  {
    qEn: 'How does the Parse & Strip Junk Params mode protect shared links?',
    qZh: '“拆解并清理脏参数”功能为什么实用？',
    aEn: 'Pasting URLs copied from Facebook, Google Ads, or Mailchimp often appends `fbclid`, `gclid`, or `mc_cid` tokens that trigger ugly share previews. Stripping them produces clean, short shareable links.',
    aZh: '从社交平台或邮件系统复制的网址经常带着又长又乱的 `fbclid` 或 `mc_cid`，一键清理可以保留干净的链接和标准 UTM。',
  },
  {
    qEn: 'Is any URL data entered here transmitted or stored on PrismUV servers?',
    qZh: '我在这个 UTM 工具里输入的网址会被上传保存吗？',
    aEn: 'Zero URL inputs or batch CSV rows leave your browser; all UTM string assembly, cleanup, and CSV export run locally via standard Web URL APIs.',
    aZh: '不会，所有链接拼接、解析、清洗和导出 CSV 全部在你本地浏览器内存瞬间完成，不向服务器上传任何业务 URL。',
  },
  {
    qEn: 'What UTM values does ChatGPT Search send automatically?',
    qZh: 'ChatGPT Search 自带外链通常附带什么 UTM 参数？',
    aEn: 'ChatGPT web search citations commonly append `?utm_source=chatgpt.com` automatically on outbound clicks, which PrismUV parses natively into its AI Referral attribution bucket.',
    aZh: 'ChatGPT Search 引流外链常自动附带 `utm_source=chatgpt.com`，PrismUV 已内置将其识别归类为 AI 搜索引流来源。',
  },
];

export default function UtmBuilderPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Free UTM Builder & URL Parser',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${base}/utm-builder`,
    description:
      '100% client-side UTM campaign URL generator with lowercase enforcement, channel presets, batch CSV export, and click-ID cleaner.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'UTM Builder', item: `${base}/utm-builder` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: UTM_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix="utm-builder" schemas={[webAppSchema, breadcrumbSchema, faqSchema]} />
      <UtmBuilderClient faqs={UTM_FAQS} />
    </>
  );
}
