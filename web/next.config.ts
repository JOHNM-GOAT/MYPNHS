import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  // Phones on the same Wi-Fi reach the dev server by the PC's LAN address (e.g. 192.168.0.106).
  // List such hostnames, comma-separated, in DEV_ORIGINS in .env.local. Development only.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  turbopack: {
    // The repo root also has a package-lock.json (Supabase CLI); pin the app root to web/.
    root: __dirname,
    // Tailwind CSS v4 (from create-next-app). Removing this rule turns all styling off.
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
