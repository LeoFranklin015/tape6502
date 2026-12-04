import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/studio.html', destination: '/studio', permanent: true },
      { source: '/play', destination: '/games', permanent: true },
    ];
  },
};

export default config;
