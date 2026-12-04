import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/studio.html', destination: '/studio', permanent: true },
      { source: '/play.html', has: [{ type: 'query', key: 'cart', value: '(?<cart>[a-z0-9]+)' }], destination: '/games/:cart', permanent: true },
      { source: '/play.html', destination: '/games', permanent: true },
      { source: '/play', destination: '/games', permanent: true },
      { source: '/embed.html', has: [{ type: 'query', key: 'cart', value: '(?<cart>[a-z0-9]+)' }], destination: '/embed/:cart', permanent: true },
      { source: '/embed.html', destination: '/embed/snake', permanent: true },
    ];
  },
};

export default config;
