import type { NextConfig } from 'next';

const config: NextConfig = {
  // The ported Budget Buddy screens live in public/app. New React pages (BeforeYouDo) go in app/.
  async rewrites() {
    return { beforeFiles: [{ source: '/', destination: '/app/index.html' }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'no-referrer' },
    ] }];
  },
  poweredByHeader: false,
};
export default config;
