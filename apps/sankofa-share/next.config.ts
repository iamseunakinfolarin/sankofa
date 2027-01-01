import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@prime-sphere/share-site'],
  // The font files the share image is drawn with live in node_modules; keep them in the deployed functions.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  outputFileTracingIncludes: { '/**': ['./node_modules/@expo-google-fonts/**/*.ttf'] },
  poweredByHeader: false,
};

export default config;
