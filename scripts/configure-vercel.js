import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function buildVercelConfig(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Provide the HTTPS origin of your Render API.');
  }
  if (
    url.protocol !== 'https:' ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    url.port ||
    !/^[a-z0-9-]+\.onrender\.com$/.test(url.hostname)
  ) {
    throw new Error('Use the Render HTTPS origin (no /api, credentials, query or fragment).');
  }

  return {
    $schema: 'https://openapi.vercel.sh/vercel.json',
    framework: 'vite',
    installCommand: 'npm ci',
    buildCommand: 'npm run build',
    outputDirectory: 'frontend/dist',
    rewrites: [
      { source: '/api', destination: url.origin + '/api' },
      { source: '/api/:path*', destination: url.origin + '/api/:path*' },
      { source: '/(.*)', destination: '/index.html' },
    ],
    headers: [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' blob: data: https://res.cloudinary.com",
              "connect-src 'self'",
              "font-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "frame-ancestors 'none'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (JSON.parse(readFileSync('package.json', 'utf8')).name !== 'fragment') {
      throw new Error('Run this command from the Fragment repository root.');
    }
    const config = buildVercelConfig(process.argv[2]);
    // Never silently replace a hand-edited deployment configuration.
    writeFileSync('vercel.json', JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
    console.log('Created vercel.json. Review and commit it before deploying the frontend.');
  } catch (error) {
    console.error(
      error.code === 'EEXIST' ? 'vercel.json already exists; review it manually.' : error.message,
    );
    process.exitCode = 1;
  }
}
