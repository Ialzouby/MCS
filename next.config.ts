import type { NextConfig } from 'next';

const preview = process.env.MCS_PUBLIC_LAUNCH !== '1';
const staticPreview = process.env.MCS_STATIC_PREVIEW === '1';

const config: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  images: { unoptimized: true },
  ...(staticPreview ? { output: 'export', trailingSlash: true } : {
    async headers() {
      return preview ? [{
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      }] : [];
    },
    async redirects() {
      return [
        { source: '/resources', destination: '/resource-library', permanent: true },
        { source: '/home', destination: '/', permanent: true },
        { source: '/mental-health-resources', destination: '/resources/mental-health-emotional-support', permanent: true },
      ];
    },
  }),
};

export default config;
