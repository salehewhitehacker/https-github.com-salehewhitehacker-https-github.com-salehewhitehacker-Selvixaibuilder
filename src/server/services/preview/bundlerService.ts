import * as esbuild from 'esbuild';
import path from 'path';
import { detectProjectStack } from '../../../shared/runtime/stackCatalog.ts';
import type { PreviewBundleResult } from '../../../shared/types/models.ts';

let cachedVendorJs: string | null = null;
let vendorBuildPromise: Promise<string> | null = null;

const RUNTIME_MODULES = new Set([
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-dom',
  'react-dom/client',
  'lucide-react',
]);

export async function getVendorRuntimeJs(): Promise<string> {
  if (cachedVendorJs) return cachedVendorJs;
  if (vendorBuildPromise) return vendorBuildPromise;

  vendorBuildPromise = (async () => {
    const entrySource = `
      import * as React from 'react';
      import * as JsxRuntime from 'react/jsx-runtime';
      import * as ReactDOM from 'react-dom';
      import * as ReactDOMClient from 'react-dom/client';
      import * as LucideReact from 'lucide-react';

      (window as any).__SELVIX_RUNTIME__ = {
        'react': React,
        'react/jsx-runtime': JsxRuntime,
        'react/jsx-dev-runtime': JsxRuntime,
        'react-dom': ReactDOM,
        'react-dom/client': ReactDOMClient,
        'lucide-react': LucideReact,
      };
    `;

    const result = await esbuild.build({
      stdin: {
        contents: entrySource,
        resolveDir: process.cwd(),
        loader: 'ts',
      },
      absWorkingDir: process.cwd(),
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      minify: true,
      define: {
        'process.env.NODE_ENV': '"production"',
      },
    });

    const js = result.outputFiles[0]?.text ?? '';
    cachedVendorJs = js;
    return js;
  })();

  return vendorBuildPromise;
}

function resolveVirtualImport(
  specifier: string,
  importerPath: string,
  fileMap: Map<string, string>
): string | null {
  let baseDir = '';
  if (specifier.startsWith('@/')) {
    specifier = specifier.slice(2);
  } else if (importerPath && importerPath !== '__selvix_entry__.tsx') {
    baseDir = path.posix.dirname(importerPath);
  }

  const candidateBase = baseDir
    ? path.posix.normalize(path.posix.join(baseDir, specifier))
    : path.posix.normalize(specifier);

  const candidates = [
    candidateBase,
    `${candidateBase}.tsx`,
    `${candidateBase}.ts`,
    `${candidateBase}.jsx`,
    `${candidateBase}.js`,
    `${candidateBase}.css`,
    `${candidateBase}/index.tsx`,
    `${candidateBase}/index.ts`,
    `${candidateBase}/index.jsx`,
    `${candidateBase}/index.js`,
  ];

  for (const candidate of candidates) {
    if (fileMap.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function bundleStaticHtmlProject(
  fileMap: Map<string, string>,
  cssParts: string[]
): Promise<PreviewBundleResult> {
  let html = fileMap.get('index.html') ?? '';
  const errors: Array<{ text: string; file?: string; line?: number; column?: number }> = [];
  const compiledScripts: string[] = [];

  // Inline local <link rel="stylesheet" href="..."> references
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (fullTag, href: string) => {
      if (/^(?:https?:)?\/\//i.test(href) || href.startsWith('data:')) {
        return fullTag;
      }
      const normalized = href.replace(/^\.?\//, '');
      const localCss = fileMap.get(normalized);
      if (typeof localCss === 'string') {
        const cleanCss = localCss
          .replace(/@import\s+["']tailwindcss["'];?/g, '')
          .replace(/<\/style>/gi, '<\\/style>');
        return `<style data-selvix-src="${normalized}">\n${cleanCss}\n</style>`;
      }
      return fullTag;
    }
  );

  // Also bundle local <script src="..."> references (JS/TS) via esbuild
  const scriptMatches = Array.from(
    html.matchAll(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi)
  );

  for (const match of scriptMatches) {
    const fullTag = match[0];
    const src = match[2];
    if (/^(?:https?:)?\/\//i.test(src) || src.startsWith('data:')) {
      continue;
    }
    const normalized = src.replace(/^\.?\//, '');
    const candidate =
      fileMap.has(normalized)
        ? normalized
        : resolveVirtualImport(`./${normalized}`, 'index.html', fileMap);

    if (!candidate) {
      errors.push({
        text: `Referenced script "${src}" in index.html was not found in project files.`,
        file: 'index.html',
      });
      continue;
    }

    try {
      const built = await esbuild.build({
        stdin: {
          contents: fileMap.get(candidate) ?? '',
          sourcefile: candidate,
          loader: candidate.endsWith('.ts')
            ? 'ts'
            : candidate.endsWith('.tsx')
            ? 'tsx'
            : candidate.endsWith('.jsx')
            ? 'jsx'
            : 'js',
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        plugins: [
          {
            name: 'selvix-static-vfs',
            setup(build) {
              build.onResolve({ filter: /.*/ }, (args) => {
                if (args.path.startsWith('.') || args.path.startsWith('@/')) {
                  const resolved = resolveVirtualImport(args.path, args.importer, fileMap);
                  if (resolved) return { path: resolved, namespace: 'selvix-vfs' };
                  return { errors: [{ text: `Cannot find module "${args.path}" imported from "${args.importer}".` }] };
                }
                return { external: true };
              });
              build.onLoad({ filter: /.*/, namespace: 'selvix-vfs' }, (args) => {
                const content = fileMap.get(args.path) ?? '';
                if (args.path.endsWith('.css')) return { contents: '', loader: 'js' };
                const loader: esbuild.Loader = args.path.endsWith('.tsx')
                  ? 'tsx'
                  : args.path.endsWith('.ts')
                  ? 'ts'
                  : args.path.endsWith('.jsx')
                  ? 'jsx'
                  : args.path.endsWith('.json')
                  ? 'json'
                  : 'js';
                return { contents: content, loader };
              });
            },
          },
        ],
      });
      const jsOut = built.outputFiles[0]?.text ?? '';
      compiledScripts.push(jsOut);
      const safeInline = jsOut.replace(/<\/script>/gi, '<\\/script>');
      html = html.replace(fullTag, `<script data-selvix-src="${candidate}">\n${safeInline}\n</script>`);
    } catch (err) {
      const buildFailure = err as {
        errors?: Array<{ text: string; location?: { file?: string; line?: number; column?: number } }>;
        message?: string;
      };
      if (Array.isArray(buildFailure.errors) && buildFailure.errors.length > 0) {
        for (const e of buildFailure.errors) {
          errors.push({
            text: e.text,
            file: e.location?.file || candidate,
            line: e.location?.line,
            column: e.location?.column,
          });
        }
      } else {
        errors.push({
          text: buildFailure.message || `Failed to compile ${candidate}`,
          file: candidate,
        });
      }
    }
  }

  // Also check any standalone .js/.ts files not loaded via <script> tag for syntax errors
  for (const [p, content] of fileMap.entries()) {
    if (!/\.(js|ts|mjs)$/i.test(p)) continue;
    try {
      await esbuild.transform(content, {
        loader: p.endsWith('.ts') ? 'ts' : 'js',
        sourcefile: p,
      });
    } catch (err) {
      const buildFailure = err as {
        errors?: Array<{ text: string; location?: { line?: number; column?: number } }>;
        message?: string;
      };
      if (Array.isArray(buildFailure.errors) && buildFailure.errors.length > 0) {
        for (const e of buildFailure.errors) {
          errors.push({
            text: e.text,
            file: p,
            line: e.location?.line,
            column: e.location?.column,
          });
        }
      } else {
        errors.push({ text: buildFailure.message || `Syntax error in ${p}`, file: p });
      }
    }
  }

  if (errors.length > 0) {
    return {
      success: false,
      previewType: 'static-web',
      entryFile: 'index.html',
      errors,
    };
  }

  return {
    success: true,
    previewType: 'static-web',
    entryFile: 'index.html',
    htmlDocument: html,
    code: compiledScripts.join('\n') || html,
    css: cssParts.join('\n'),
  };
}

export async function bundleVirtualProject(
  files: Array<{ path: string; content: string }>
): Promise<PreviewBundleResult> {
  const fileMap = new Map<string, string>();
  const cssParts: string[] = [];

  for (const file of files) {
    const cleanPath = file.path.replace(/^\/+/, '');
    fileMap.set(cleanPath, file.content);
    if (cleanPath.endsWith('.css')) {
      const strippedCss = file.content
        .replace(/@import\s+["']tailwindcss["'];?/g, '')
        .replace(/@custom-variant[^;]+;/g, '');
      cssParts.push(strippedCss);
    }
  }

  const entryCandidate = fileMap.has('src/App.tsx')
    ? './src/App.tsx'
    : fileMap.has('src/App.jsx')
    ? './src/App.jsx'
    : fileMap.has('App.tsx')
    ? './App.tsx'
    : null;

  // Support static HTML5 / CSS3 / JS sandboxed projects natively when no React entry exists
  if (!entryCandidate) {
    if (fileMap.has('index.html')) {
      return bundleStaticHtmlProject(fileMap, cssParts);
    }

    const detectedStack = detectProjectStack(files);
    if (detectedStack !== 'react-vite') {
      return {
        success: true,
        previewType: 'non-browser',
        nonBrowserInfo: {
          detectedStack,
          reason: `This ${detectedStack} project runs in the server Sandbox Console / Code workspace rather than a browser DOM preview.`,
        },
      };
    }

    return {
      success: false,
      previewType: 'react',
      errors: [
        {
          text: 'Entry component "src/App.tsx" or "index.html" not found. Create src/App.tsx with a default export App component.',
          file: 'src/App.tsx',
        },
      ],
    };
  }

  const entrySource = `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import App from '${entryCandidate}';

    class PreviewErrorBoundary extends React.Component<
      { children: React.ReactNode },
      { error: Error | null }
    > {
      constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error: Error) {
        return { error };
      }
      componentDidCatch(error: Error) {
        try {
          window.parent.postMessage(
            { type: 'SELVIX_PREVIEW_ERROR', message: error.message, stack: error.stack || '' },
            '*'
          );
        } catch {}
      }
      render() {
        if (this.state.error) {
          return React.createElement(
            'div',
            {
              style: {
                padding: '24px',
                fontFamily: 'ui-monospace, monospace',
                background: '#fef2f2',
                color: '#991b1b',
                border: '1px solid #fecaca',
                borderRadius: '12px',
                margin: '16px',
              },
            },
            React.createElement('div', { style: { fontWeight: 700, marginBottom: '8px' } }, 'Runtime Error'),
            React.createElement('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '12px' } }, this.state.error.message)
          );
        }
        return this.props.children;
      }
    }

    const rootEl = document.getElementById('root');
    if (rootEl) {
      createRoot(rootEl).render(
        React.createElement(PreviewErrorBoundary, null, React.createElement(App))
      );
    }
  `;

  try {
    const result = await esbuild.build({
      stdin: {
        contents: entrySource,
        sourcefile: '__selvix_entry__.tsx',
        loader: 'tsx',
      },
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      jsx: 'automatic',
      plugins: [
        {
          name: 'selvix-virtual-fs',
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              if (RUNTIME_MODULES.has(args.path)) {
                return { path: args.path, namespace: 'selvix-shim' };
              }

              if (args.path.startsWith('.') || args.path.startsWith('@/')) {
                const resolved = resolveVirtualImport(args.path, args.importer, fileMap);
                if (resolved) {
                  return { path: resolved, namespace: 'selvix-vfs' };
                }
                return {
                  errors: [
                    {
                      text: `Cannot find module "${args.path}" imported from "${args.importer}".`,
                    },
                  ],
                };
              }

              return {
                errors: [
                  {
                    text: `Package "${args.path}" is not available in the browser preview sandbox. Supported packages: react, react-dom, lucide-react.`,
                  },
                ],
              };
            });

            build.onLoad({ filter: /.*/, namespace: 'selvix-shim' }, (args) => {
              return {
                contents: `module.exports = window.__SELVIX_RUNTIME__['${args.path}'];`,
                loader: 'js',
              };
            });

            build.onLoad({ filter: /.*/, namespace: 'selvix-vfs' }, (args) => {
              const content = fileMap.get(args.path) ?? '';
              if (args.path.endsWith('.css')) {
                return { contents: '', loader: 'js' };
              }
              const loader: esbuild.Loader = args.path.endsWith('.tsx')
                ? 'tsx'
                : args.path.endsWith('.ts')
                ? 'ts'
                : args.path.endsWith('.jsx')
                ? 'jsx'
                : args.path.endsWith('.json')
                ? 'json'
                : 'js';

              return { contents: content, loader };
            });
          },
        },
      ],
    });

    return {
      success: true,
      previewType: 'react',
      entryFile: entryCandidate.replace(/^\.\//, ''),
      code: result.outputFiles[0]?.text ?? '',
      css: cssParts.join('\n'),
    };
  } catch (err: unknown) {
    const buildFailure = err as {
      errors?: Array<{ text: string; location?: { file?: string; line?: number; column?: number } }>;
      message?: string;
    };

    if (Array.isArray(buildFailure.errors) && buildFailure.errors.length > 0) {
      return {
        success: false,
        previewType: 'react',
        errors: buildFailure.errors.map((e) => ({
          text: e.text,
          file: e.location?.file,
          line: e.location?.line,
          column: e.location?.column,
        })),
      };
    }

    return {
      success: false,
      previewType: 'react',
      errors: [{ text: buildFailure.message || 'Unknown build failure while bundling preview.' }],
    };
  }
}
