import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(webDir, '..', '..');
const tmpOutDir = path.join(webDir, 'dist-standalone');
const outputFile = path.join(repoRoot, 'github-pages', 'index.html');
const standaloneClientPath = path.join(webDir, 'src', 'standalone', 'standaloneClient.ts');
const serverClientPath = path.join(webDir, 'src', 'api', 'client.ts');

function parseOutDirArg() {
  const idx = process.argv.indexOf('--dir');
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  return null;
}

function standaloneClientAliasPlugin() {
  return {
    name: 'caresim-standalone-client-alias',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && path.resolve(resolved.id) === serverClientPath) {
        return standaloneClientPath;
      }
      return null;
    },
  };
}

function escapeInlineScript(jsCode) {
  return jsCode.replace(/<\/script/gi, '<\\/script');
}

function injectHeadMetadata(html) {
  return html.replace(
    /<title>.*?<\/title>/i,
    '<title>CareSim AI – Interaktive Pflegesimulation (GitHub Pages Edition)</title>\n    <link rel="preconnect" href="https://api.openai.com" crossorigin />'
  );
}

async function run() {
  const splitOutDir = parseOutDirArg();
  const targetDir = splitOutDir ?? tmpOutDir;

  console.log(
    splitOutDir
      ? `[CareSim] Baue aufgeteilte GitHub-Pages-Version nach: ${splitOutDir}`
      : '[CareSim] Baue GitHub Pages Standalone-Edition (Einzeldatei)...'
  );

  await build({
    root: webDir,
    base: './',
    configFile: false,
    plugins: [standaloneClientAliasPlugin(), react(), tailwindcss()],
    build: {
      outDir: targetDir,
      emptyOutDir: true,
      cssCodeSplit: Boolean(splitOutDir),
      assetsInlineLimit: splitOutDir ? 4096 : 100_000_000,
      rollupOptions: {
        output: splitOutDir
          ? {
              manualChunks(id) {
                if (id.includes('node_modules/@google/genai') || id.includes('node_modules/zod')) {
                  return 'vendor-genai';
                }
                if (id.includes('node_modules/lucide-react')) {
                  return 'vendor-icons';
                }
                if (id.includes('node_modules/react') || id.includes('node_modules/zustand')) {
                  return 'vendor-react';
                }
                return undefined;
              },
            }
          : {
              inlineDynamicImports: true,
            },
      },
    },
  });

  if (splitOutDir) {
    const indexHtmlPath = path.join(splitOutDir, 'index.html');
    const html = injectHeadMetadata(fs.readFileSync(indexHtmlPath, 'utf-8'));
    fs.writeFileSync(indexHtmlPath, html, 'utf-8');
    fs.writeFileSync(path.join(splitOutDir, '.nojekyll'), '', 'utf-8');
    console.log(`[CareSim] Fertig: ${splitOutDir}`);
    return;
  }

  let html = injectHeadMetadata(fs.readFileSync(path.join(tmpOutDir, 'index.html'), 'utf-8'));

  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (_fullMatch, href) => {
      const cleanRel = href.replace(/^\.\//, '').replace(/^\//, '');
      const css = fs.readFileSync(path.join(tmpOutDir, cleanRel), 'utf-8');
      return `<style>${css}</style>`;
    }
  );

  html = html.replace(
    /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
    (_fullMatch, src) => {
      const cleanRel = src.replace(/^\.\//, '').replace(/^\//, '');
      const js = escapeInlineScript(fs.readFileSync(path.join(tmpOutDir, cleanRel), 'utf-8'));
      return `<script type="module">${js}</script>`;
    }
  );

  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, html, 'utf-8');
  fs.rmSync(tmpOutDir, { recursive: true, force: true });

  const sizeKb = (fs.statSync(outputFile).size / 1024).toFixed(1);
  console.log(`[CareSim] Fertig: ${outputFile} (${sizeKb} KB)`);
}

run().catch((err) => {
  console.error('[CareSim] Fehler beim Standalone-Build:', err);
  process.exit(1);
});
