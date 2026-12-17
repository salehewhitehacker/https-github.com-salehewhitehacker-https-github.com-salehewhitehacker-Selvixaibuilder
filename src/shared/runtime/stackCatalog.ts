import type {
  DatabaseTargetId,
  FileLanguage,
  ProjectStackId,
} from '../types/models.ts';

export interface StackCatalogEntry {
  id: Exclude<ProjectStackId, 'auto'>;
  label: string;
  shortLabel: string;
  category: 'frontend' | 'backend' | 'mobile' | 'systems' | 'database';
  languages: string[];
  requiredBinary: string | null;
  defaultEntryHint: string;
  installHint?: string;
}

export const STACK_CATALOG: StackCatalogEntry[] = [
  // Frontend
  {
    id: 'react-vite',
    label: 'React + TypeScript (Vite)',
    shortLabel: 'React + TS',
    category: 'frontend',
    languages: ['TypeScript', 'TSX', 'CSS3'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/App.tsx',
  },
  {
    id: 'html-css-js',
    label: 'HTML5 + CSS3 + JavaScript',
    shortLabel: 'HTML5/JS',
    category: 'frontend',
    languages: ['HTML5', 'CSS3', 'JavaScript'],
    requiredBinary: 'node',
    defaultEntryHint: 'index.html',
  },
  {
    id: 'vue',
    label: 'Vue 3',
    shortLabel: 'Vue.js',
    category: 'frontend',
    languages: ['Vue', 'TypeScript', 'CSS3'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/App.vue',
  },
  {
    id: 'svelte',
    label: 'Svelte',
    shortLabel: 'Svelte',
    category: 'frontend',
    languages: ['Svelte', 'TypeScript', 'CSS3'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/App.svelte',
  },
  {
    id: 'nextjs',
    label: 'Next.js (App Router)',
    shortLabel: 'Next.js',
    category: 'frontend',
    languages: ['TypeScript', 'TSX', 'React'],
    requiredBinary: 'node',
    defaultEntryHint: 'app/page.tsx',
  },
  {
    id: 'nuxt',
    label: 'Nuxt 3',
    shortLabel: 'Nuxt',
    category: 'frontend',
    languages: ['Vue', 'TypeScript'],
    requiredBinary: 'node',
    defaultEntryHint: 'app.vue',
  },
  {
    id: 'angular',
    label: 'Angular',
    shortLabel: 'Angular',
    category: 'frontend',
    languages: ['TypeScript', 'HTML5', 'CSS3'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/app/app.component.ts',
  },
  // Backend
  {
    id: 'node-express',
    label: 'Node.js + Express.js',
    shortLabel: 'Node/Express',
    category: 'backend',
    languages: ['TypeScript', 'JavaScript', 'Node.js'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/index.ts',
  },
  {
    id: 'nestjs',
    label: 'NestJS (TypeScript)',
    shortLabel: 'NestJS',
    category: 'backend',
    languages: ['TypeScript', 'Node.js'],
    requiredBinary: 'node',
    defaultEntryHint: 'src/main.ts',
  },
  {
    id: 'python-cli',
    label: 'Python (App / Script / Unittest)',
    shortLabel: 'Python',
    category: 'backend',
    languages: ['Python'],
    requiredBinary: 'python3',
    defaultEntryHint: 'main.py',
  },
  {
    id: 'python-fastapi',
    label: 'Python + FastAPI',
    shortLabel: 'FastAPI',
    category: 'backend',
    languages: ['Python'],
    requiredBinary: 'python3',
    defaultEntryHint: 'app/main.py',
  },
  {
    id: 'python-django',
    label: 'Python + Django',
    shortLabel: 'Django',
    category: 'backend',
    languages: ['Python'],
    requiredBinary: 'python3',
    defaultEntryHint: 'manage.py',
  },
  {
    id: 'php-laravel',
    label: 'PHP / Laravel',
    shortLabel: 'PHP/Laravel',
    category: 'backend',
    languages: ['PHP'],
    requiredBinary: 'php',
    defaultEntryHint: 'routes/web.php',
    installHint: 'Install PHP 8.2+ and Composer on your target host or container to execute Laravel/PHP routes natively.',
  },
  {
    id: 'java-spring',
    label: 'Java / Spring Boot',
    shortLabel: 'Spring Boot',
    category: 'backend',
    languages: ['Java'],
    requiredBinary: 'javac',
    defaultEntryHint: 'src/main/java/com/example/Application.java',
    installHint: 'Install JDK 17+ and Maven/Gradle on your target host or CI runner to compile and run Spring Boot.',
  },
  {
    id: 'csharp-aspnet',
    label: 'C# / ASP.NET Core',
    shortLabel: 'ASP.NET Core',
    category: 'backend',
    languages: ['C#'],
    requiredBinary: 'dotnet',
    defaultEntryHint: 'Program.cs',
    installHint: 'Install .NET 8 SDK (`dotnet`) to compile and run ASP.NET Core APIs natively.',
  },
  {
    id: 'go-api',
    label: 'Go (API / CLI)',
    shortLabel: 'Go',
    category: 'backend',
    languages: ['Go'],
    requiredBinary: 'go',
    defaultEntryHint: 'main.go',
    installHint: 'Install Go 1.22+ (`go`) to run `go build` and `go test` natively.',
  },
  {
    id: 'rust-cli',
    label: 'Rust (Cargo / CLI / API)',
    shortLabel: 'Rust',
    category: 'backend',
    languages: ['Rust'],
    requiredBinary: 'rustc',
    defaultEntryHint: 'src/main.rs',
    installHint: 'Install Rust (`rustup` / `cargo`) to compile and test Rust crates natively.',
  },
  // Mobile
  {
    id: 'flutter-dart',
    label: 'Flutter + Dart',
    shortLabel: 'Flutter/Dart',
    category: 'mobile',
    languages: ['Dart', 'Flutter'],
    requiredBinary: 'dart',
    defaultEntryHint: 'lib/main.dart',
    installHint: 'Install Flutter / Dart SDK to run `dart analyze`, `flutter test`, and device builds.',
  },
  {
    id: 'kotlin-android',
    label: 'Android Native (Kotlin)',
    shortLabel: 'Kotlin Android',
    category: 'mobile',
    languages: ['Kotlin'],
    requiredBinary: 'kotlinc',
    defaultEntryHint: 'app/src/main/java/com/example/app/MainActivity.kt',
    installHint: 'Open the exported project in Android Studio or run Gradle with Android SDK installed.',
  },
  {
    id: 'swift-ios',
    label: 'iOS Native (Swift / SwiftUI)',
    shortLabel: 'Swift iOS',
    category: 'mobile',
    languages: ['Swift'],
    requiredBinary: 'swiftc',
    defaultEntryHint: 'Sources/App.swift',
    installHint: 'Open in Xcode on macOS or compile with Swift toolchain (`swift build`) on a Swift host.',
  },
  // Systems
  {
    id: 'c-cli',
    label: 'C (GCC C11)',
    shortLabel: 'C (GCC)',
    category: 'systems',
    languages: ['C'],
    requiredBinary: 'gcc',
    defaultEntryHint: 'main.c',
  },
  {
    id: 'cpp-cli',
    label: 'C++ (G++ C++20)',
    shortLabel: 'C++ (G++)',
    category: 'systems',
    languages: ['C++'],
    requiredBinary: 'g++',
    defaultEntryHint: 'main.cpp',
  },
  // Database
  {
    id: 'sql-database',
    label: 'SQL (Schemas, Migrations & Queries)',
    shortLabel: 'SQL / DB',
    category: 'database',
    languages: ['SQL'],
    requiredBinary: 'python3',
    defaultEntryHint: 'schema.sql',
  },
];

export const DATABASE_CATALOG: Array<{
  id: Exclude<DatabaseTargetId, 'auto' | 'none'>;
  label: string;
}> = [
  { id: 'postgresql', label: 'PostgreSQL' },
  { id: 'mysql', label: 'MySQL' },
  { id: 'sqlite', label: 'SQLite' },
  { id: 'mongodb', label: 'MongoDB' },
  { id: 'redis', label: 'Redis' },
  { id: 'supabase', label: 'Supabase' },
];

export function getStackCatalogEntry(
  stackId: Exclude<ProjectStackId, 'auto'>
): StackCatalogEntry {
  return (
    STACK_CATALOG.find((s) => s.id === stackId) ?? STACK_CATALOG[0]
  );
}

export function inferFileLanguage(rawPath: string): FileLanguage {
  const path = rawPath.trim().toLowerCase();
  const baseName = path.split('/').pop() || path;

  if (baseName === 'dockerfile' || baseName.endsWith('.dockerfile')) return 'shell';
  if (path.endsWith('.tsx')) return 'tsx';
  if (path.endsWith('.ts')) return 'typescript';
  if (path.endsWith('.jsx')) return 'jsx';
  if (path.endsWith('.js') || path.endsWith('.mjs') || path.endsWith('.cjs')) return 'javascript';
  if (path.endsWith('.css') || path.endsWith('.scss')) return 'css';
  if (path.endsWith('.html') || path.endsWith('.htm')) return 'html';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.md') || path.endsWith('.mdx')) return 'markdown';
  if (path.endsWith('.py')) return 'python';
  if (path.endsWith('.php')) return 'php';
  if (path.endsWith('.java')) return 'java';
  if (path.endsWith('.cs')) return 'csharp';
  if (path.endsWith('.go')) return 'go';
  if (path.endsWith('.rs')) return 'rust';
  if (path.endsWith('.dart')) return 'dart';
  if (path.endsWith('.kt') || path.endsWith('.kts')) return 'kotlin';
  if (path.endsWith('.swift')) return 'swift';
  if (path.endsWith('.sql')) return 'sql';
  if (path.endsWith('.c') || path.endsWith('.h')) return 'c';
  if (
    path.endsWith('.cpp') ||
    path.endsWith('.cc') ||
    path.endsWith('.cxx') ||
    path.endsWith('.hpp') ||
    path.endsWith('.hh')
  ) {
    return 'cpp';
  }
  if (path.endsWith('.vue')) return 'vue';
  if (path.endsWith('.svelte')) return 'svelte';
  if (path.endsWith('.yml') || path.endsWith('.yaml')) return 'yaml';
  if (path.endsWith('.toml')) return 'toml';
  if (path.endsWith('.xml') || path.endsWith('.csproj') || path.endsWith('.plist')) return 'xml';
  if (path.endsWith('.sh') || path.endsWith('.bash') || path.endsWith('.env') || path.endsWith('.env.example')) {
    return 'shell';
  }
  return 'plaintext';
}

export function detectProjectStack(
  files: Array<{ path: string; content: string }>,
  preferredStack?: ProjectStackId
): Exclude<ProjectStackId, 'auto'> {
  if (preferredStack && preferredStack !== 'auto') {
    return preferredStack;
  }

  const paths = files.map((f) => f.path.replace(/^\/+/, ''));
  const lowerPaths = paths.map((p) => p.toLowerCase());
  const byLowerPath = new Map<string, string>();
  for (const f of files) {
    byLowerPath.set(f.path.replace(/^\/+/, '').toLowerCase(), f.content);
  }

  // React + Vite entry
  if (
    byLowerPath.has('src/app.tsx') ||
    byLowerPath.has('src/app.jsx') ||
    byLowerPath.has('app.tsx')
  ) {
    return 'react-vite';
  }

  // Inspect package.json dependencies
  const pkgJson = byLowerPath.get('package.json');
  if (pkgJson) {
    try {
      const parsed = JSON.parse(pkgJson) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
      if (deps['next']) return 'nextjs';
      if (deps['nuxt']) return 'nuxt';
      if (deps['@angular/core']) return 'angular';
      if (deps['@nestjs/core']) return 'nestjs';
      if (deps['svelte']) return 'svelte';
      if (deps['vue']) return 'vue';
      if (deps['react']) return 'react-vite';
      if (deps['express'] || deps['fastify'] || deps['koa'] || deps['hono']) return 'node-express';
    } catch {
      // ignore invalid package.json
    }
  }

  if (lowerPaths.some((p) => p.endsWith('.vue'))) return 'vue';
  if (lowerPaths.some((p) => p.endsWith('.svelte'))) return 'svelte';
  if (lowerPaths.some((p) => p === 'pubspec.yaml' || p.endsWith('.dart'))) return 'flutter-dart';
  if (lowerPaths.some((p) => p.endsWith('.kt') || p.endsWith('.kts'))) return 'kotlin-android';
  if (lowerPaths.some((p) => p === 'package.swift' || p.endsWith('.swift'))) return 'swift-ios';
  if (lowerPaths.some((p) => p === 'cargo.toml' || p.endsWith('.rs'))) return 'rust-cli';
  if (lowerPaths.some((p) => p === 'go.mod' || p.endsWith('.go'))) return 'go-api';
  if (lowerPaths.some((p) => p.endsWith('.csproj') || p.endsWith('.cs'))) return 'csharp-aspnet';
  if (lowerPaths.some((p) => p === 'pom.xml' || p.endsWith('.java'))) return 'java-spring';
  if (lowerPaths.some((p) => p === 'composer.json' || p.endsWith('.php'))) return 'php-laravel';

  if (lowerPaths.some((p) => p.endsWith('.cpp') || p.endsWith('.cc') || p.endsWith('.cxx'))) {
    return 'cpp-cli';
  }
  if (lowerPaths.some((p) => p.endsWith('.c'))) {
    return 'c-cli';
  }

  const pyFiles = lowerPaths.filter((p) => p.endsWith('.py'));
  if (pyFiles.length > 0) {
    const allPyContent = files
      .filter((f) => f.path.toLowerCase().endsWith('.py') || f.path.toLowerCase() === 'requirements.txt')
      .map((f) => f.content)
      .join('\n')
      .toLowerCase();
    if (allPyContent.includes('fastapi')) return 'python-fastapi';
    if (allPyContent.includes('django') || lowerPaths.includes('manage.py')) return 'python-django';
    return 'python-cli';
  }

  if (lowerPaths.some((p) => p === 'index.html')) {
    return 'html-css-js';
  }

  if (
    lowerPaths.length > 0 &&
    lowerPaths.every((p) => p.endsWith('.sql') || p.endsWith('.md') || p.endsWith('.env.example'))
  ) {
    return 'sql-database';
  }

  if (lowerPaths.some((p) => p.endsWith('.sql')) && !lowerPaths.some((p) => p.endsWith('.ts') || p.endsWith('.js'))) {
    return 'sql-database';
  }

  if (lowerPaths.some((p) => p.endsWith('.ts') || p.endsWith('.js') || p.endsWith('.mjs'))) {
    return 'node-express';
  }

  return 'react-vite';
}
