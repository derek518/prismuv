export function getSiteBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.PUBLIC_BASE_URL ||
    'https://prismuv.com';
  return raw.replace(/\/+$/, '');
}
