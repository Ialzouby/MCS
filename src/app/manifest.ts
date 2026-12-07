import type { MetadataRoute } from 'next';
export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Muslim Cancer Support',
    short_name: 'MCS',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#faf9f3',
    theme_color: '#0e322d',
    icons: [192, 512].map(size => ({ src: `/brand/app-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  };
}
