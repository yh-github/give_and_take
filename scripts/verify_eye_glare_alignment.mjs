import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let outDir = os.tmpdir();
  let style = 'both';
  for (const arg of argv) {
    if (arg.startsWith('--out-dir=')) {
      outDir = path.resolve(arg.slice('--out-dir='.length));
    } else if (arg.startsWith('--style=')) {
      style = arg.slice('--style='.length);
    }
  }
  return { outDir, style };
}

const VIRTUAL_ENTRY_URL = '/src/__eye_audit_entry__.tsx';
const VIRTUAL_ENTRY_FS = path.resolve(ROOT_DIR, 'src/__eye_audit_entry__.tsx');

function buildVirtualEntrySource(styleMode) {
  return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { EYE_ANCHORS } from './levels/ninja_garden/eyeAnchors.ts';
import { SpriteEyeOverlay, type EyeStyleId } from './levels/ninja_garden/eyeOverlays.tsx';

const SPRITE_BOX_CQW: Record<string, { w: number; h: number }> = {
  'ninja_edge_peek.png': { w: 10.2, h: 10.2 },
  'ninja_peek_over.png': { w: 9.0, h: 9.0 },
  'ninja_crouch_shadow.png': { w: 8.8, h: 8.8 },
  'ninja_canopy_perch.png': { w: 8.8, h: 8.8 },
  'ninja_statue_mimic.png': { w: 11.0, h: 11.0 },
  'ninja_revealed.png': { w: 10.6, h: 10.6 },
  'water_buffalo.png': { w: 12.2, h: 9.2 },
  'frog_idle.png': { w: 7.6, h: 6.4 },
  'owl_perch.png': { w: 7.2, h: 8.4 }
};

function AuditSpriteCard({
  spriteFile,
  flipX,
  eyeStyle,
  isLit,
  debugOverlay,
  tint,
  label,
  imgBrightness,
  lookDir
}: {
  spriteFile: string;
  flipX: boolean;
  eyeStyle: EyeStyleId;
  isLit: boolean;
  debugOverlay: boolean;
  tint: 'amber' | 'moon' | null;
  label: string;
  imgBrightness: number;
  lookDir: { dx: number; dy: number };
}) {
  const box = SPRITE_BOX_CQW[spriteFile] || { w: 10, h: 10 };
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg bg-slate-950/90 border border-slate-800 p-2">
      <div className="text-[10px] font-mono text-slate-300 text-center leading-tight">{label}</div>
      <div
        data-audit-card="true"
        data-sprite-file={spriteFile}
        data-flip-x={flipX ? 'true' : 'false'}
        data-eye-style={eyeStyle}
        className="relative flex items-center justify-center bg-[#060913] rounded"
        style={{
          width: \`\${box.w}cqw\`,
          height: \`\${box.h}cqw\`
        }}
      >
        <img
          src={\`./sprites/\${spriteFile}\`}
          alt={spriteFile}
          className="w-full h-full object-contain select-none"
          style={{
            transform: flipX ? 'scaleX(-1)' : undefined,
            filter: \`brightness(\${imgBrightness})\`
          }}
        />
        <SpriteEyeOverlay
          spriteFile={spriteFile}
          boxWidthCqw={box.w}
          boxHeightCqw={box.h}
          flipX={flipX}
          eyeStyle={eyeStyle}
          debugOverlay={debugOverlay}
          state={{
            glintStrength: 1,
            bodyOpacity: 1,
            isLit,
            isBlinking: true,
            tint,
            lookDir,
            phaseMs: 320
          }}
        />
      </div>
    </div>
  );
}

function EyeAuditApp() {
  const styleMode = ${JSON.stringify(styleMode)};
  const spriteFiles = Object.keys(EYE_ANCHORS);
  const deviceSamples = [
    'ninja_edge_peek.png',
    'ninja_peek_over.png',
    'ninja_crouch_shadow.png',
    'owl_perch.png',
    'frog_idle.png',
    'water_buffalo.png'
  ];

  const showGlint = styleMode === 'glint' || styleMode === 'both';
  const showGoogly = styleMode === 'googly' || styleMode === 'both';

  return (
    <div className="min-h-screen bg-[#04070f] text-slate-100 p-4 flex flex-col gap-8 font-sans">
      <section id="sheet-high-zoom" className="bg-[#080d1a] border border-slate-800 rounded-xl p-4">
        <h1 className="text-lg font-bold text-amber-200 mb-1">
          Ninja Garden Eye Alignment Audit — High Zoom (1500cqw container, 1cqw = 15px)
        </h1>
        <p className="text-xs text-slate-400 mb-4">
          Cyan dashed = projected object-contain bounds | Pink = measured socket ellipse | Crosshairs = projected socket centers
        </p>
        <div
          className="flex flex-col gap-3"
          style={{ width: '1500px', containerType: 'inline-size' }}
        >
          {spriteFiles.map((spriteFile) => {
            const spec = EYE_ANCHORS[spriteFile];
            return (
              <div
                key={spriteFile}
                className="flex flex-nowrap items-center gap-2 border-b border-slate-800/80 pb-3"
              >
                <div className="w-[190px] shrink-0 text-xs font-mono text-slate-300 pr-2">
                  <div className="font-bold text-cyan-300">{spriteFile}</div>
                  <div>native: {spec.nativeWidth}x{spec.nativeHeight}</div>
                  <div>eyes: {spec.eyes.length}</div>
                </div>

                {showGlint && (
                  <>
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={false}
                      eyeStyle="glint"
                      isLit={false}
                      debugOverlay={true}
                      tint="amber"
                      label="glint + dbg (R)"
                      imgBrightness={0.78}
                      lookDir={{ dx: 0.75, dy: 0.25 }}
                    />
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={true}
                      eyeStyle="glint"
                      isLit={false}
                      debugOverlay={true}
                      tint="moon"
                      label="glint + dbg (L)"
                      imgBrightness={0.78}
                      lookDir={{ dx: -0.75, dy: 0.25 }}
                    />
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={false}
                      eyeStyle="glint"
                      isLit={false}
                      debugOverlay={false}
                      tint="amber"
                      label="dark amber (R)"
                      imgBrightness={0.26}
                      lookDir={{ dx: 0.75, dy: 0.25 }}
                    />
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={true}
                      eyeStyle="glint"
                      isLit={false}
                      debugOverlay={false}
                      tint="moon"
                      label="dark moon (L)"
                      imgBrightness={0.26}
                      lookDir={{ dx: -0.75, dy: 0.25 }}
                    />
                  </>
                )}

                {showGoogly && (
                  <>
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={false}
                      eyeStyle="googly"
                      isLit={true}
                      debugOverlay={false}
                      tint="amber"
                      label="googly lit (R)"
                      imgBrightness={1.0}
                      lookDir={{ dx: 0.75, dy: 0.25 }}
                    />
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={true}
                      eyeStyle="googly"
                      isLit={true}
                      debugOverlay={false}
                      tint="moon"
                      label="googly lit (L)"
                      imgBrightness={1.0}
                      lookDir={{ dx: 0.75, dy: 0.25 }}
                    />
                    <AuditSpriteCard
                      spriteFile={spriteFile}
                      flipX={false}
                      eyeStyle="googly"
                      isLit={false}
                      debugOverlay={false}
                      tint="amber"
                      label="googly dark (R)"
                      imgBrightness={0.26}
                      lookDir={{ dx: -0.6, dy: 0.4 }}
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section id="sheet-device-scales" className="bg-[#080d1a] border border-slate-800 rounded-xl p-4 w-fit">
        <h2 className="text-base font-bold text-cyan-200 mb-3">
          Phone (375px), Laptop (430px), and 2x Zoomed Legibility Strip
        </h2>
        <div className="flex flex-col gap-6">
          {[
            { title: 'Phone Viewport (375px)', widthPx: 375, scale: 1 },
            { title: 'Laptop Frame (430px)', widthPx: 430, scale: 1 },
            { title: 'Phone 2x Zoom (375px @ scale 2)', widthPx: 375, scale: 2 }
          ].map((vp) => (
            <div key={vp.title} className="border border-slate-800 rounded-lg p-3 bg-[#050811]">
              <div className="text-xs font-mono text-slate-300 mb-2">{vp.title}</div>
              <div style={{ width: \`\${vp.widthPx * vp.scale}px\`, height: vp.scale === 2 ? '340px' : 'auto' }}>
                <div
                  style={{
                    width: \`\${vp.widthPx}px\`,
                    containerType: 'inline-size',
                    transform: vp.scale !== 1 ? \`scale(\${vp.scale})\` : undefined,
                    transformOrigin: 'top left'
                  }}
                  className="flex flex-wrap gap-2"
                >
                {deviceSamples.map((spriteFile) => (
                  <React.Fragment key={\`\${vp.title}-\${spriteFile}\`}>
                    {showGlint && (
                      <AuditSpriteCard
                        spriteFile={spriteFile}
                        flipX={false}
                        eyeStyle="glint"
                        isLit={false}
                        debugOverlay={false}
                        tint="amber"
                        label="glint"
                        imgBrightness={0.26}
                        lookDir={{ dx: 0.7, dy: 0.3 }}
                      />
                    )}
                    {showGoogly && (
                      <AuditSpriteCard
                        spriteFile={spriteFile}
                        flipX={false}
                        eyeStyle="googly"
                        isLit={true}
                        debugOverlay={false}
                        tint="amber"
                        label="googly"
                        imgBrightness={1.0}
                        lookDir={{ dx: 0.7, dy: 0.3 }}
                      />
                    )}
                  </React.Fragment>
                ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<EyeAuditApp />);
`;
}

async function runAudit() {
  const { outDir, style } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });

  const watchdog = setTimeout(() => {
    console.error('❌ Eye audit timed out after 60s');
    process.exit(1);
  }, 60000);
  watchdog.unref();

  const virtualEntryCode = buildVirtualEntrySource(style);
  const auditPlugin = {
    name: 'eye-audit-virtual-plugin',
    resolveId(id) {
      if (id === VIRTUAL_ENTRY_URL || id === VIRTUAL_ENTRY_FS) return VIRTUAL_ENTRY_FS;
      return null;
    },
    load(id) {
      if (id === VIRTUAL_ENTRY_FS) return virtualEntryCode;
      return null;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/__eye-audit') {
          const rawHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <title>Ninja Garden Eye Alignment Audit</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="${VIRTUAL_ENTRY_URL}"></script>
  </body>
</html>`;
          const html = await server.transformIndexHtml('/__eye-audit', rawHtml);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html');
          res.end(html);
          return;
        }
        next();
      });
    }
  };

  const server = await createServer({
    configFile: path.resolve(ROOT_DIR, 'vite.config.js'),
    root: ROOT_DIR,
    plugins: [auditPlugin],
    server: { port: 0, host: '127.0.0.1' },
    logLevel: 'error'
  });

  await server.listen();
  const addr = server.httpServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5179;
  const auditUrl = `http://127.0.0.1:${port}/__eye-audit`;

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()} for ${res.url()}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewport({ width: 1720, height: 1400, deviceScaleFactor: 1 });
    await page.goto(auditUrl, { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-audit-card="true"]', { timeout: 10000 });

    const verification = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((res, rej) => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', () => rej(new Error(`Failed to load ${img.src}`)), { once: true });
              })
        )
      );

      const cards = Array.from(document.querySelectorAll('[data-audit-card="true"]'));
      const failures = [];
      let checked = 0;

      for (const card of cards) {
        const spriteFile = card.getAttribute('data-sprite-file');
        const eyeStyle = card.getAttribute('data-eye-style');
        const flipX = card.getAttribute('data-flip-x');
        const img = card.querySelector('img');
        const svg = card.querySelector('svg[data-testid="sprite-eye-overlay"]');
        if (!img || !svg) {
          failures.push(`${spriteFile} (${eyeStyle}, flip=${flipX}): missing img or svg`);
          continue;
        }
        if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
          failures.push(`${spriteFile}: invalid natural size ${img.naturalWidth}x${img.naturalHeight}`);
          continue;
        }
        const pointerEvents = getComputedStyle(svg).pointerEvents;
        if (pointerEvents !== 'none') {
          failures.push(`${spriteFile}: pointerEvents=${pointerEvents}, expected none`);
        }

        const imgRect = img.getBoundingClientRect();
        const svgRect = svg.getBoundingClientRect();
        const natAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = imgRect.width / imgRect.height;

        let expW, expH;
        if (natAspect > boxAspect) {
          expW = imgRect.width;
          expH = imgRect.width / natAspect;
        } else {
          expH = imgRect.height;
          expW = imgRect.height * natAspect;
        }
        const expLeft = imgRect.left + (imgRect.width - expW) / 2;
        const expTop = imgRect.top + (imgRect.height - expH) / 2;

        const maxErr = Math.max(
          Math.abs(svgRect.left - expLeft),
          Math.abs(svgRect.top - expTop),
          Math.abs(svgRect.width - expW),
          Math.abs(svgRect.height - expH)
        );
        if (maxErr > 0.75) {
          failures.push(
            `${spriteFile} (${eyeStyle}, flip=${flipX}): rect mismatch maxErr=${maxErr.toFixed(2)}px ` +
              `(svg=${svgRect.left.toFixed(1)},${svgRect.top.toFixed(1)},${svgRect.width.toFixed(1)}x${svgRect.height.toFixed(1)} ` +
              `exp=${expLeft.toFixed(1)},${expTop.toFixed(1)},${expW.toFixed(1)}x${expH.toFixed(1)})`
          );
        }
        checked++;
      }

      return { checked, failures };
    });

    if (errors.length > 0) {
      throw new Error(`Browser errors:\n${errors.join('\n')}`);
    }
    if (verification.failures.length > 0) {
      throw new Error(`DOM geometry verification failed:\n${verification.failures.join('\n')}`);
    }

    const highZoomEl = await page.$('#sheet-high-zoom');
    const deviceEl = await page.$('#sheet-device-scales');
    const highZoomPath = path.join(outDir, 'eye_glare_sheet_high_zoom.png');
    const devicePath = path.join(outDir, 'eye_glare_sheet_device_scales.png');
    await highZoomEl.screenshot({ path: highZoomPath });
    await deviceEl.screenshot({ path: devicePath });

    console.log(`✅ Verified ${verification.checked} rendered eye overlays in Chromium (maxRectError < 0.75px, 0 page errors)`);
    console.log(`📸 High-zoom sheet: ${highZoomPath}`);
    console.log(`📱 Device-scale sheet: ${devicePath}`);
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

runAudit().catch((err) => {
  console.error('❌ Eye alignment audit failed:', err);
  process.exit(1);
});
