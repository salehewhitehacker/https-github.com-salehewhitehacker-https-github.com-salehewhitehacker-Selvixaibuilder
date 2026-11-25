import * as esbuild from 'esbuild';
import path from 'path';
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

  if (!entryCandidate) {
    return {
      success: false,
      errors: [
        {
          text: 'Entry component "src/App.tsx" not found. Create src/App.tsx with a default export App component.',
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
      errors: [{ text: buildFailure.message || 'Unknown build failure while bundling preview.' }],
    };
  }
}
