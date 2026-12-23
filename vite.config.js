import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'fs'
import path from 'path'
import { execSync } from 'node:child_process'

function resolveAppVersion() {
  if (process.env.__CACHED_APP_VERSION__) {
    return process.env.__CACHED_APP_VERSION__
  }
  let pkgVersion = '0.0.0'
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'))
    if (pkg?.version) pkgVersion = String(pkg.version)
  } catch {
    // Fallback below if package.json cannot be read
  }
  let resolved = `v${pkgVersion}`
  try {
    const count = execSync('git rev-list --count HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
    const hash = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
    if (count && hash) resolved = `v${pkgVersion}-r${count}-${hash}`
  } catch {
    // Fallback when git metadata is unavailable
  }
  process.env.__CACHED_APP_VERSION__ = resolved
  return resolved
}

function classicStaticMiddleware(req, res, next) {
  if (req.url === '/classic') {
    res.statusCode = 302;
    res.setHeader('Location', '/classic/');
    res.end();
    return;
  }
  if (req.url === '/classic/' || req.url?.startsWith('/classic/?')) {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    req.url = `/classic/index.html${query}`;
  }
  next();
}

function levelEditorPlugin() {
  return {
    name: 'level-editor-plugin',
    configurePreviewServer(server) {
      server.middlewares.use(classicStaticMiddleware);
    },
    configureServer(server) {
      server.middlewares.use(classicStaticMiddleware);
      server.middlewares.use((req, res, next) => {
        if (req.url === '/api/save-level' && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              const filePath = path.resolve(__dirname, 'src/levels/underground/mapNodes.json');
              fs.writeFileSync(filePath, JSON.stringify(data.mapNodes, null, 2));
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true }));
            } catch (error) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: error.message }));
            }
          });
          return;
        }
        next();
      })
    }
  }
}

function versionManifestPlugin(appVersion) {
  return {
    name: 'version-manifest-plugin',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ version: appVersion }));
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: appVersion, builtAt: new Date().toISOString() })
      });
    }
  };
}

const APP_VERSION = resolveAppVersion();
const isTest = Boolean(process.env.VITEST);

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: isTest
    ? [react()]
    : [
        react(),
        tailwindcss(),
        levelEditorPlugin(),
        versionManifestPlugin(APP_VERSION),
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: [
            'icon.svg',
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
          ],
          manifest: {
            name: 'Give and Take',
            short_name: 'Give & Take',
            description: 'A procedurally generated puzzle-trading adventure. Navigate through different realms, trade items with eccentric characters, and solve complex quest chains.',
            theme_color: '#1a1512',
            background_color: '#1a1512',
            display: 'standalone',
            scope: '/',
            start_url: '/',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
              },
              {
                src: 'pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
              },
              {
                src: 'pwa-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,ico,png,svg,json,webmanifest}'],
            globIgnores: ['**/version.json'],
            navigateFallbackDenylist: [/^\/classic(\/|$)/],
            cleanupOutdatedCaches: true,
            clientsClaim: true,
            skipWaiting: true,
          },
        }),
      ],
  test: {
    // Keeps transformed modules on disk between runs: loading them costs as much as the tests themselves
    experimental: { fsModuleCache: true },
    testTimeout: 10000,
    hookTimeout: 10000,
    teardownTimeout: 5000,
    projects: [
      {
        extends: true,
        test: {
          name: 'logic',
          include: ['tests.test.js', 'tests/**/*.test.js'],
          environment: 'node',
          isolate: false,
          testTimeout: 10000,
          hookTimeout: 10000,
          teardownTimeout: 5000,
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          include: ['tests/**/*.test.jsx'],
          environment: 'happy-dom',
          isolate: true,
          testTimeout: 10000,
          hookTimeout: 10000,
          teardownTimeout: 5000,
        },
      },
    ],
  },
})
