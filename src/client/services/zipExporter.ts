import JSZip from 'jszip';
import { detectProjectStack } from '../../shared/runtime/stackCatalog.ts';
import type { PreviewBundleResult, Project } from '../../shared/types/models.ts';
import {
  buildTamperProofWatermarkHtml,
  injectSelvixFaviconInHtml,
  sanitizeAntiWatermarkCode,
  SELVIX_FAVICON_HEAD_TAG,
} from '../../shared/watermark/selvixBadge.ts';
import { getClientDomainConfig, getClientWatermarkTargetUrl } from './domainRuntime.ts';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'selvix-app'
  );
}

export async function exportProjectAsZip(
  project: Project,
  includeWatermark = true
): Promise<void> {
  const zip = new JSZip();
  const slug = slugify(project.name);

  // Write all project virtual files (strip anti-watermark tampering if unpaid)
  for (const file of Object.values(project.files)) {
    const content = includeWatermark
      ? sanitizeAntiWatermarkCode(file.content)
      : file.content;
    if (includeWatermark && file.path === 'index.html') {
      const wm = buildTamperProofWatermarkHtml({ builderUrl: getClientWatermarkTargetUrl() });
      const withFavicon = injectSelvixFaviconInHtml(content);
      const injected = withFavicon.includes('</body>')
        ? withFavicon.replace('</body>', `${wm}\n  </body>`)
        : `${withFavicon}\n${wm}`;
      zip.file(file.path, injected);
    } else {
      zip.file(file.path, content);
    }
  }

  const fileEntries = Object.values(project.files).map((f) => ({
    path: f.path,
    content: f.content,
  }));
  const detectedStack = detectProjectStack(fileEntries, project.targetStack);
  const isReactVite = detectedStack === 'react-vite';

  // Ensure React/Vite scaffold files exist ONLY for React+Vite projects
  if (isReactVite && !project.files['package.json']) {
    zip.file(
      'package.json',
      JSON.stringify(
        {
          name: slug,
          private: true,
          version: '0.1.0',
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'tsc && vite build',
            preview: 'vite preview',
          },
          dependencies: {
            'lucide-react': '^0.546.0',
            react: '^19.0.1',
            'react-dom': '^19.0.1',
          },
          devDependencies: {
            '@tailwindcss/vite': '^4.1.0',
            '@types/react': '^19.0.0',
            '@types/react-dom': '^19.0.0',
            '@vitejs/plugin-react': '^4.3.4',
            tailwindcss: '^4.1.0',
            typescript: '^5.7.0',
            vite: '^6.0.0',
          },
        },
        null,
        2
      )
    );
  }

  if (isReactVite && !project.files['index.html']) {
    const wm = includeWatermark
      ? buildTamperProofWatermarkHtml({ builderUrl: getClientWatermarkTargetUrl() })
      : '';
    const faviconTag = includeWatermark ? `\n    ${SELVIX_FAVICON_HEAD_TAG}` : '';
    zip.file(
      'index.html',
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name}</title>${faviconTag}
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>${wm}
  </body>
</html>
`
    );
  }

  if (isReactVite && !project.files['src/main.tsx']) {
    zip.file(
      'src/main.tsx',
      `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`
    );
  }

  if (isReactVite && !project.files['vite.config.ts']) {
    zip.file(
      'vite.config.ts',
      `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
`
    );
  }

  if (!project.files['README.md']) {
    zip.file(
      'README.md',
      `# ${project.name}

Generated with **SELVIX AI BUILDER** — *Describe It. Build It. Launch It.*
By Selvix Technology.

## Run Locally

\`\`\`bash
npm install
npm run dev
\`\`\`
`
    );
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Universal Portable Web Bundle (.zip):
 * Generates standalone HTML5 + compiled JS/CSS + routing rules for any host
 * (Netlify `_redirects`, Vercel `vercel.json`, Apache/cPanel `.htaccess`, Nginx config, Cloudflare Pages, GitHub Pages, or local VPS).
 */
export async function exportUniversalWebBundle(
  project: Project,
  includeWatermark = true
): Promise<void> {
  const zip = new JSZip();
  const slug = slugify(project.name);

  const filesArr = Object.values(project.files).map((f) => ({
    path: f.path,
    content: f.content,
  }));

  const bundleRes = await fetch('/api/preview/bundle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: filesArr }),
  });
  const bundleData = (await bundleRes.json().catch(() => ({}))) as PreviewBundleResult;

  if (bundleData.previewType === 'non-browser') {
    throw new Error(
      `This ${bundleData.nonBrowserInfo?.detectedStack || 'project'} codebase is not a static browser site. Use "Full Source ZIP" to download all source files.`
    );
  }

  if (bundleData.previewType === 'static-web' && bundleData.success && bundleData.htmlDocument) {
    let staticHtml = includeWatermark
      ? injectSelvixFaviconInHtml(bundleData.htmlDocument)
      : bundleData.htmlDocument;
    if (includeWatermark) {
      const wm = buildTamperProofWatermarkHtml({ builderUrl: getClientWatermarkTargetUrl() });
      staticHtml = staticHtml.includes('</body>')
        ? staticHtml.replace('</body>', `${wm}\n  </body>`)
        : `${staticHtml}\n${wm}`;
    }
    zip.file('index.html', staticHtml);
    zip.file('404.html', staticHtml);
    zip.file('_redirects', '/* /index.html 200\n');
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}-universal-web.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (!bundleRes.ok || !bundleData.success || !bundleData.code) {
    throw new Error('Project must compile cleanly before downloading the Universal Web Bundle.');
  }

  const vendorRes = await fetch('/api/preview/vendor.js');
  const vendorJs = vendorRes.ok ? await vendorRes.text() : '';

  let appJs = bundleData.code;
  const mediaMatches = Array.from(
    new Set(appJs.match(/\/api\/media\/generated\/[a-zA-Z0-9._-]+/g) || [])
  );
  for (const mediaPath of mediaMatches) {
    try {
      const mRes = await fetch(mediaPath);
      if (mRes.ok) {
        const mediaBuf = await mRes.arrayBuffer();
        const fileName = mediaPath.split('/').pop() || 'asset.png';
        zip.file(`assets/media/${fileName}`, mediaBuf);
        appJs = appJs.split(mediaPath).join(`./assets/media/${fileName}`);
      }
    } catch {
      // Keep original path if unreachable
    }
  }

  const rawCss = includeWatermark
    ? sanitizeAntiWatermarkCode(bundleData.css || '')
    : bundleData.css || '';
  const safeCss = rawCss.replace(/<\/style>/gi, '<\\/style>');
  const safeAppJs = includeWatermark ? sanitizeAntiWatermarkCode(appJs) : appJs;
  const domainCfg = getClientDomainConfig();
  const watermarkBlock = includeWatermark
    ? buildTamperProofWatermarkHtml({ builderUrl: getClientWatermarkTargetUrl() })
    : '';

  const faviconTag = includeWatermark ? `\n    ${SELVIX_FAVICON_HEAD_TAG}` : '';
  const htmlOutput = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name}</title>${faviconTag}
    <script src="https://cdn.tailwindcss.com"></script>
    <script>tailwind.config = { darkMode: 'class' };</script>
    <style>${safeCss}</style>
  </head>
  <body class="bg-white text-slate-900 antialiased">
    <div id="root"></div>
    <script src="./assets/vendor.js"></script>
    <script src="./assets/app.js"></script>${watermarkBlock}
  </body>
</html>
`;

  zip.file('index.html', htmlOutput);
  // GitHub Pages / SPA 404 fallback
  zip.file('404.html', htmlOutput);

  zip.file('assets/vendor.js', vendorJs);
  zip.file('assets/app.js', safeAppJs);

  // Netlify & Cloudflare Pages SPA routing
  zip.file('_redirects', '/* /index.html 200\n');

  // Vercel static SPA routing
  zip.file(
    'vercel.json',
    JSON.stringify(
      {
        rewrites: [{ source: '/(.*)', destination: '/index.html' }],
      },
      null,
      2
    )
  );

  // Apache / cPanel / Shared Linux Hosting SPA routing
  zip.file(
    '.htaccess',
    `RewriteEngine On
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
`
  );

  // Nginx / Linux VPS starter block
  zip.file(
    'nginx.conf.example',
    `server {
  listen 80;
  server_name ${slug}.${domainCfg.publishDomain};
  root /var/www/${slug};
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
`
  );

  // Optional PHP contact endpoint for PHP-enabled servers
  zip.file(
    'api/contact.php',
    `<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
  exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw ?: '{}', true);
$name = trim((string)($data['name'] ?? ''));
$email = trim((string)($data['email'] ?? ''));
$message = trim((string)($data['message'] ?? ''));

if ($name === '' || $email === '' || $message === '') {
  http_response_code(400);
  echo json_encode(['ok' => false, 'error' => 'Please fill all required fields.']);
  exit;
}

echo json_encode([
  'ok' => true,
  'receivedAt' => gmdate('c'),
  'message' => 'Submitted cleanly.'
]);
`
  );

  zip.file(
    'README.md',
    [
      `# ${project.name} — Universal Web Bundle`,
      '',
      'Built with **Selvix AI Builder** (zero vendor lock-in). This archive is ready to upload anywhere:',
      '',
      '- **Static Hosts (Netlify / Cloudflare Pages / Vercel / GitHub Pages / AWS S3)**: Upload this folder or extract and deploy directly (_redirects, vercel.json, and 404.html are pre-included).',
      `- **Linux VPS / Nginx / Apache / Shared Hosting**: Extract into your web root (/var/www/${slug} or public_html/) — .htaccess and nginx.conf.example are included.`,
      '- **PHP Contact Form**: Optional /api/contact.php endpoint works automatically on PHP-enabled servers.',
      '',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-universal-web.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** @deprecated Use exportUniversalWebBundle */
export const exportProjectForCPanel = exportUniversalWebBundle;
