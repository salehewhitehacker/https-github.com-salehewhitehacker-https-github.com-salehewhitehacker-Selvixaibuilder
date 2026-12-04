import JSZip from 'jszip';
import type { Project } from '../../shared/types/models.ts';
import {
  buildTamperProofWatermarkHtml,
  sanitizeAntiWatermarkCode,
} from '../../shared/watermark/selvixBadge.ts';
import { getClientDomainConfig } from './domainRuntime.ts';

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
      const wm = buildTamperProofWatermarkHtml({ builderUrl: getClientDomainConfig().studioUrl });
      const injected = content.includes('</body>')
        ? content.replace('</body>', `${wm}\n  </body>`)
        : `${content}\n${wm}`;
      zip.file(file.path, injected);
    } else {
      zip.file(file.path, content);
    }
  }

  // Ensure runnable scaffold files exist if not already present in project.files
  if (!project.files['package.json']) {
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

  if (!project.files['index.html']) {
    const wm = includeWatermark
      ? buildTamperProofWatermarkHtml({ builderUrl: getClientDomainConfig().studioUrl })
      : '';
    zip.file(
      'index.html',
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>${wm}
  </body>
</html>
`
    );
  }

  if (!project.files['src/main.tsx']) {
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

  if (!project.files['vite.config.ts']) {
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

Generated with **SELVIX AI STUDIO** — *Describe It. Build It. Launch It.*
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
 * Clean cPanel-Ready Export (Zero Vendor Lock-in):
 * Generates standalone HTML5 + Tailwind CDN + compiled JS/CSS + PHP 8 contact/MySQL starter + .htaccess
 * that opens immediately on any cPanel shared hosting or custom domain without Node.js.
 */
export async function exportProjectForCPanel(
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
  const bundleData = (await bundleRes.json().catch(() => ({}))) as {
    success?: boolean;
    code?: string;
    css?: string;
  };

  if (!bundleRes.ok || !bundleData.success || !bundleData.code) {
    throw new Error('Project must compile cleanly before exporting for cPanel.');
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
    ? buildTamperProofWatermarkHtml({ builderUrl: domainCfg.studioUrl })
    : '';

  zip.file(
    'index.html',
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name}</title>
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
`
  );

  zip.file('assets/vendor.js', vendorJs);
  zip.file('assets/app.js', safeAppJs);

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
  'message' => 'Submitted cleanly via Selvix cPanel PHP handler.'
]);
`
  );

  zip.file(
    '.htaccess',
    `RewriteEngine On
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
`
  );

  zip.file(
    'README_CPANEL.txt',
    `SELVIX AI STUDIO — Clean cPanel Hosting Export
Project: ${project.name}
Subdomain Target: ${slug}.${domainCfg.publishDomain}

HOW TO DEPLOY ON CPANEL (ZERO NODE.JS NEEDED):
1. Log in to cPanel -> File Manager.
2. Open public_html/ (or your wildcard subdomain folder for ${slug}.${domainCfg.publishDomain}).
3. Upload this ZIP and click "Extract".
4. Your site opens immediately in any browser! PHP endpoints live in /api/contact.php.
`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-cpanel-ready.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
