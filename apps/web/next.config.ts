import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@afyattude/ui-tokens',
    '@afyattude/shared-types',
    '@afyattude/api-client',
    '@afyattude/clinical-math',
  ],
};

export default nextConfig;
