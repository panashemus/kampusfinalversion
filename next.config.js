/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: false,
  },
  images: { unoptimized: true },
  outputFileTracingIncludes: {
    '/api/kritic-audit': ['./data/kritic-intelligence/**/*'],
  },
};

module.exports = nextConfig;
