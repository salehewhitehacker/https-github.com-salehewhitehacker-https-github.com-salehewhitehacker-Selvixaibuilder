import crypto from 'crypto';
import type {
  AIBuildRequest,
  AIExecutionMode,
  AITaskComplexity,
  ApprovalRequirement,
  BrowserCheckReport,
  CompletionReportDTO,
  DeepThinkingAlternative,
  DeepThinkingAnalysis,
  DesignSystemProfile,
  ModelRoutingRoleEntry,
  ProjectMemoryDTO,
  QualityAuditReport,
  QualityCategoryScore,
  RequirementChecklistItem,
  SandboxExecutionResult,
  SecurityAuditFinding,
  SecurityAuditReport,
  SecuritySeverity,
} from '../../../shared/types/models.ts';

export interface VirtualFile {
  path: string;
  content: string;
}

function uniq(items: string[], limit = 16): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

function lineOfIndex(content: string, index: number): number {
  if (index <= 0) return 1;
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

// ============================================================================
// A. DEEP THINKING ENGINE
// ============================================================================
export function analyzeDeepThinking(params: {
  request: AIBuildRequest;
  complexity: AITaskComplexity;
  executionMode: AIExecutionMode;
  existingFiles: VirtualFile[];
  memory?: ProjectMemoryDTO | null;
}): DeepThinkingAnalysis {
  const prompt = (params.request.prompt || '').trim();
  const lower = prompt.toLowerCase();
  const hasExisting = params.existingFiles.length > 0;

  const isSimple =
    params.request.mode === 'chat' ||
    (params.complexity === 'simple' && hasExisting && !/\b(auth|payment|database|security|migration|admin)\b/i.test(lower));

  const complexityScore =
    params.complexity === 'simple'
      ? isSimple ? 2 : 3
      : params.complexity === 'medium'
      ? 5
      : params.complexity === 'complex'
      ? 7
      : 9;

  if (isSimple) {
    return {
      complexity: params.complexity,
      complexityScore,
      planningDepth: 'minimal',
      skippedHeavyPlanning: true,
      summary:
        params.request.mode === 'chat'
          ? 'Advisory question — answering directly without modifying files or running heavy planning.'
          : 'Focused edit on existing workspace — fast-tracking directly to surgical file update.',
      explicitRequirements: uniq([prompt.slice(0, 140)], 3),
      implicitRequirements: ['Preserve existing layout, state, and unrelated files.'],
      alternatives: [
        {
          approach: 'Direct surgical edit',
          pros: 'Fastest turnaround, lowest token cost, minimal regression risk.',
          cons: 'Not intended for architectural rewrites.',
          selected: true,
        },
      ],
      risks: ['Unintended side effects if unrelated code is rewritten.'],
      selectedStrategy: 'Fast Build — touch only the targeted file(s) and verify cleanly.',
      executionPlan: [
        'Inspect targeted file(s) in current workspace',
        'Apply minimal change preserving existing behavior',
        'Run fast validation check',
      ],
    };
  }

  // Extract explicit & implicit requirements for medium/complex/large tasks
  const explicit: string[] = [];
  const implicit: string[] = [];
  const risks: string[] = [];

  if (/e[-\s]?commerce|shop|store|marketplace|duka|cart|checkout/i.test(lower)) {
    explicit.push('Build e-commerce storefront with catalog browsing and purchase flow');
    implicit.push('Shopping cart persistence, inventory/price validation, and order status tracking');
    implicit.push('Separate admin product/order management view');
    risks.push('Client-side price tampering if totals are not recomputed server-side');
  }
  if (/auth|login|signup|account|akaunti|usajili|role|rbac/i.test(lower)) {
    explicit.push('User authentication and account lifecycle');
    implicit.push('Session verification, role-based access control, and safe error messages');
    risks.push('Unauthorized access if routes rely on client-provided user IDs or roles');
  }
  if (/payment|checkout|stripe|palmpesa|azampay|selcom|malipo|billing/i.test(lower)) {
    explicit.push('Payment processing and transaction tracking');
    implicit.push('Webhook signature verification, idempotent fulfillment, and audit trail');
    risks.push('Double-crediting or spoofing without server-side payment verification');
  }
  if (/database|postgres|supabase|sql|schema|table|migration/i.test(lower)) {
    explicit.push('Persistent relational database schema and CRUD access');
    implicit.push('Parameterized queries, migration safety, and row-level ownership checks');
    risks.push('Data loss or broken foreign keys during destructive schema updates');
  }
  if (/admin|dashboard|analytics|report|ripoti/i.test(lower)) {
    explicit.push('Dashboard views with real metrics and management controls');
    implicit.push('Admin-only route gating, pagination/filtering, and empty-state handling');
    risks.push('Exposing sensitive platform metrics to non-admin users');
  }
  if (/api|backend|server|endpoint|webhook|express/i.test(lower)) {
    explicit.push('Server-side API layer and business logic');
    implicit.push('Input validation, rate limiting, and structured error handling');
  }
  if (explicit.length === 0) {
    explicit.push(prompt.slice(0, 160));
  }
  implicit.push('Responsive desktop & mobile layout with accessible labels and contrast');
  implicit.push('Verify changes against actual existing files before overwriting');
  if (hasExisting && params.memory?.knownBugs.some((b) => b.status === 'open')) {
    implicit.push('Avoid reintroducing or ignoring previously recorded open project bugs');
    risks.push('Existing open bugs in project memory may interact with new changes');
  }
  if (params.existingFiles.length > 15) {
    risks.push('Large codebase — narrow context selection required to avoid dropping unchanged modules');
  }
  if (risks.length === 0) {
    risks.push('Ensure generated imports, types, and routes match existing project files cleanly');
  }

  const alternatives: DeepThinkingAlternative[] = [
    {
      approach: 'Modular incremental architecture (layered components + typed services)',
      pros: 'Preserves existing code, easier to test, lower risk of regressions, scales cleanly.',
      cons: 'Slightly more files than a single monolithic component.',
      selected: true,
    },
    {
      approach: 'Single-file monolithic rewrite',
      pros: 'Fewer initial files.',
      cons: 'Hard to maintain, risks deleting working logic, poor reusability.',
      selected: false,
    },
  ];
  if (!hasExisting && /dashboard|e[-\s]?commerce|saas|platform/i.test(lower)) {
    alternatives.push({
      approach: 'Static frontend-only prototype with mock data',
      pros: 'Fast initial visual demo.',
      cons: 'Incomplete for production — lacks real persistence, auth, and server validation.',
      selected: false,
    });
  }

  const executionPlan = uniq(
    [
      'Reconcile current workspace files and long-term project memory',
      'Select industry-appropriate design system and component architecture',
      'Implement core data models, backend endpoints, and security boundaries',
      'Build responsive frontend views wired to real state/APIs',
      'Run security audit, quality checks, and sandbox validation',
      'Trigger bounded self-healing repair if any error is detected',
      'Persist checkpoint snapshot and updated completion report',
    ],
    7
  );

  return {
    complexity: params.complexity,
    complexityScore,
    planningDepth: params.complexity === 'medium' ? 'standard' : 'deep',
    skippedHeavyPlanning: false,
    summary: `Classified as ${params.complexity} (score ${complexityScore}/10). Applying ${
      params.complexity === 'medium' ? 'standard' : 'deep'
    } architectural analysis with ${implicit.length} implicit requirement(s) and ${risks.length} tracked risk(s).`,
    explicitRequirements: uniq(explicit, 8),
    implicitRequirements: uniq(implicit, 8),
    alternatives,
    risks: uniq(risks, 6),
    selectedStrategy:
      params.executionMode === 'parallel_decomposed'
        ? 'Multi-agent parallel decomposition with conflict-checked file ownership and full security/quality gates.'
        : 'Modular incremental build with security audit, real sandbox validation, and persistent checkpointing.',
    executionPlan,
  };
}

// ============================================================================
// G. INTELLIGENT UI/UX DESIGN ENGINE
// ============================================================================
export function selectDesignSystem(
  prompt: string,
  files: VirtualFile[],
  previous?: DesignSystemProfile | null
): DesignSystemProfile {
  const combined = `${prompt}\n${files
    .filter((f) => /index\.css|App\.tsx|index\.html/i.test(f.path))
    .map((f) => f.content.slice(0, 800))
    .join('\n')}`.toLowerCase();

  if (previous && !/\b(redesign|rebrand|new theme|change colors?|dark mode|light mode)\b/i.test(prompt)) {
    return previous;
  }

  if (/fintech|bank|wallet|crypto|finance|payment|invoice|accounting|malipo|fedha|pesa|saccos|loan|mkopo/i.test(combined)) {
    return {
      industry: 'Fintech & Payments',
      audience: 'Business owners, finance teams, and mobile-first customers',
      typography: {
        headingFont: 'Plus Jakarta Sans (tight tracking, semibold)',
        bodyFont: 'DM Sans with JetBrains Mono / tabular-nums for financial figures',
        scaleNotes: 'Crisp display numerals with quiet sentence-case labels and zero uppercase shouting.',
      },
      colors: {
        primary: '#0A2540',
        secondary: '#0F62FE',
        accent: '#047857',
        surface: '#F6F8FB',
        ink: '#0B1220',
      },
      layoutStyle: 'Asymmetric hero + single-elevation KPI strip + clean hairline-divided ledger rows',
      spacingSystem: '8px base grid, generous outer padding (>=24px), whitespace over nested bordered boxes',
      navigationPattern: 'Clean top header or collapsible sidebar with single primary action',
      responsiveStrategy: 'Fluid 1440px desktop baseline collapsing smoothly to stacked 390px mobile cards',
      accessibilityNotes: 'WCAG AA contrast >= 4.5:1, visible focus rings, tabular-nums, >=44px touch targets',
    };
  }

  if (/e[-\s]?commerce|shop|store|marketplace|fashion|retail|duka|product|cart|boutique|biashara/i.test(combined)) {
    return {
      industry: 'E-Commerce & Retail',
      audience: 'Shoppers browsing and purchasing products on mobile and desktop',
      typography: {
        headingFont: 'Bricolage Grotesque or Fraunces (editorial retail display)',
        bodyFont: 'DM Sans (clear pricing with tabular-nums)',
        scaleNotes: 'Focused product titles, clear price hierarchy, unboxed quiet metadata separators.',
      },
      colors: {
        primary: '#111827',
        secondary: '#1F2937',
        accent: '#C2410C',
        surface: '#FAFAFA',
        ink: '#0F172A',
      },
      layoutStyle: 'Editorial hero showcase + airy product grid (1 featured + 1 catalog) + working slide-over cart',
      spacingSystem: 'Open gallery rhythm with generous breathing room and hairline dividers',
      navigationPattern: 'Sticky minimal top bar with live search, segmented category filter tabs, and cart counter',
      responsiveStrategy: '2-column product grid on mobile, 3-4 columns on 1440px desktop',
      accessibilityNotes: 'Descriptive alt text, keyboard-accessible cart drawer, >=44px tap targets',
    };
  }

  if (/restaurant|cafe|coffee|bakery|food|hotel|resort|safari|travel|tour|chakula|mgahawa|hoteli|utalii/i.test(combined)) {
    return {
      industry: 'Hospitality, Dining & Travel',
      audience: 'Guests exploring menus, rooms, packages, and booking online',
      typography: {
        headingFont: 'Fraunces or Playfair Display (warm editorial serif)',
        bodyFont: 'DM Sans (clean readable descriptions & tabular prices)',
        scaleNotes: 'Generous display headlines with text-wrap balance and calm body measure (65ch).',
      },
      colors: {
        primary: '#1C2A24',
        secondary: '#374A41',
        accent: '#B45309',
        surface: '#FBFBF9',
        ink: '#171C19',
      },
      layoutStyle: 'Full-bleed atmospheric hero + curated menu/package chapters + inline reservation/booking modal',
      spacingSystem: 'Editorial pacing alternating rich feature bands with open whitespace rests',
      navigationPattern: 'Quiet transparent-to-solid sticky nav with clean text links and one Reserve/Book CTA',
      responsiveStrategy: 'Mobile-first booking drawer and single-column menu cards collapsing gracefully to split grids',
      accessibilityNotes: 'WCAG AA contrast over every gradient/image surface, semantic form labels, >=44px buttons',
    };
  }

  if (/health|clinic|hospital|medical|doctor|pharmacy|fitness|dental|wellness|afya|daktari|hospitali/i.test(combined)) {
    return {
      industry: 'Healthcare & Wellness',
      audience: 'Patients, clinicians, and care coordinators',
      typography: {
        headingFont: 'Manrope (calm, trustworthy geometry)',
        bodyFont: 'DM Sans (high legibility at 15-16px, line-height 1.6)',
        scaleNotes: 'Clear specialist hierarchy, quiet unboxed availability text, tabular appointment times.',
      },
      colors: {
        primary: '#0F766E',
        secondary: '#115E59',
        accent: '#0369A1',
        surface: '#F5FAF9',
        ink: '#0F172A',
      },
      layoutStyle: 'Reassuring split hero + structured service chapters + working appointment booking flow',
      spacingSystem: 'Relaxed vertical rhythm reducing cognitive load with subtle hairline dividers',
      navigationPattern: 'Clean top navigation with prominent Book Appointment primary action',
      responsiveStrategy: 'Mobile-first booking form with >=44px touch targets and clear validation',
      accessibilityNotes: 'High contrast labels, explicit error feedback, keyboard-navigable modals',
    };
  }

  if (/school|education|course|lms|academy|university|student|tutor|shule|elimu|chuo|kozi/i.test(combined)) {
    return {
      industry: 'Education & Learning',
      audience: 'Students, instructors, and academic administrators',
      typography: {
        headingFont: 'Plus Jakarta Sans (approachable structured clarity)',
        bodyFont: 'DM Sans (comfortable long-form reading at 16px)',
        scaleNotes: 'Natural chapter numbering (01. Modules, 02. Practice) and tabular progress metrics.',
      },
      colors: {
        primary: '#1E3A8A',
        secondary: '#1D4ED8',
        accent: '#B45309',
        surface: '#F8FAFC',
        ink: '#0F172A',
      },
      layoutStyle: 'Focused hero + curriculum/module explorer + interactive enrollment or quiz preview',
      spacingSystem: 'Clear section breathing room separating courses, instructors, and FAQs',
      navigationPattern: 'Sticky top header + mobile drawer + clean segmented category tabs',
      responsiveStrategy: 'Responsive 1-to-3 column course grids with zero horizontal overflow',
      accessibilityNotes: 'Clear focus order, readable line-height (1.6), semantic heading hierarchy',
    };
  }

  if (/real\s*estate|property|house|apartment|construction|architect|interior|nyumba|ardhi|ujenzi/i.test(combined)) {
    return {
      industry: 'Real Estate & Architecture',
      audience: 'Buyers, tenants, investors, and project clients',
      typography: {
        headingFont: 'Cormorant Garamond or Playfair Display (refined architectural serif)',
        bodyFont: 'Manrope (crisp specs with tabular-nums for area & pricing)',
        scaleNotes: 'Measured luxury scale with wide whitespace and quiet inline property metadata.',
      },
      colors: {
        primary: '#18181B',
        secondary: '#3F3F46',
        accent: '#0F766E',
        surface: '#FAFAF9',
        ink: '#18181B',
      },
      layoutStyle: 'Editorial property showcase + interactive filterable listings + detail & viewing request modal',
      spacingSystem: 'Architectural whitespace grid with single-level soft borders',
      navigationPattern: 'Minimal top bar with filter navigation and Schedule Viewing CTA',
      responsiveStrategy: '1-column mobile listing cards scaling to 3-column desktop gallery',
      accessibilityNotes: 'High contrast captions, clear focus rings, accessible listing filters',
    };
  }

  if (/portfolio|agency|studio|creative|design|architect|photographer|freelance|kampuni|huduma/i.test(combined)) {
    return {
      industry: 'Creative Studio & Agency',
      audience: 'Prospective clients, founders, and hiring leaders',
      typography: {
        headingFont: 'Bricolage Grotesque (distinctive modern editorial display)',
        bodyFont: 'Manrope (refined body copy at 15-16px)',
        scaleNotes: 'Bold typographic hierarchy with balanced headlines and quiet unboxed project metadata.',
      },
      colors: {
        primary: '#111827',
        secondary: '#334155',
        accent: '#0F766E',
        surface: '#FFFFFF',
        ink: '#09090B',
      },
      layoutStyle: 'Signature asymmetric hero + curated case study showcase + capabilities list + working inquiry modal',
      spacingSystem: 'Generous editorial margins (py-20 to py-28 on desktop) and hairline dividers',
      navigationPattern: 'Minimal single-row top navigation with clean text links and one primary Contact action',
      responsiveStrategy: 'Crisp fluid desktop 1440px canvas collapsing cleanly to mobile 390px',
      accessibilityNotes: 'WCAG AA contrast, reduced-motion transitions, single focal anchor per fold',
    };
  }

  return {
    industry: 'Modern Web Product & SaaS',
    audience: 'Global web and mobile users',
    typography: {
      headingFont: 'Plus Jakarta Sans (modern geometric display)',
      bodyFont: 'DM Sans (crisp UI legibility with tabular-nums on metrics)',
      scaleNotes: 'Restrained 3-level type scale with clamp() hero headline and text-wrap: balance.',
    },
    colors: {
      primary: '#0F172A',
      secondary: '#1E293B',
      accent: '#0F62FE',
      surface: '#F8FAFC',
      ink: '#0F172A',
    },
    layoutStyle: 'High-conviction hero + interactive product showcase + focused feature sections + single closing CTA',
    spacingSystem: 'Consistent 8px spacing scale, airy sections, hairline dividers instead of nested cards',
    navigationPattern: 'Sticky clean top navbar with mobile drawer and one high-intent primary CTA',
    responsiveStrategy: 'Full 1440px desktop composition scaling seamlessly down to 390px mobile',
    accessibilityNotes: 'Semantic landmarks, ARIA labels on icon buttons, WCAG AA contrast, focus-visible rings',
  };
}

export function formatDesignSystemDirective(ds: DesignSystemProfile): string {
  return [
    `DESIGN SYSTEM (${ds.industry} — Audience: ${ds.audience}):`,
    `- Typography (import via Google Fonts in src/index.css): ${ds.typography.headingFont} / ${ds.typography.bodyFont}. ${ds.typography.scaleNotes}`,
    `- Color Budget (60-30-10): Primary ${ds.colors.primary}, Secondary ${ds.colors.secondary}, Accent ${ds.colors.accent}, Surface ${ds.colors.surface}, Ink ${ds.colors.ink}.`,
    `- Layout & Craft: ${ds.layoutStyle}. ${ds.spacingSystem}.`,
    `- Navigation & Responsive: ${ds.navigationPattern}. ${ds.responsiveStrategy}.`,
    `- Accessibility: ${ds.accessibilityNotes}.`,
    `- Anti-Slop Discipline: NO static pill badges on metadata (use clean text with · separators), NO nested bordered cards inside cards, NO thick left accent borders (border-l-4), NO pulsing decorative status dots, NO purple gradient clichés, NO fake telemetry/version tickers, NO dead buttons or unwired icons.`,
  ].join('\n');
}

// ============================================================================
// 10. INTELLIGENT PROJECT SCOPE MANAGEMENT
// ============================================================================
export function buildScopeChecklist(params: {
  prompt: string;
  files: VirtualFile[];
  previous?: RequirementChecklistItem[];
}): RequirementChecklistItem[] {
  const combinedPrompt = params.prompt.toLowerCase();
  const existingMap = new Map((params.previous ?? []).map((item) => [item.id, item]));
  const items: Array<Omit<RequirementChecklistItem, 'status' | 'evidenceFiles'> & { matcher: RegExp }> = [];

  const pushUnique = (
    item: Omit<RequirementChecklistItem, 'status' | 'evidenceFiles'> & { matcher: RegExp }
  ) => {
    if (!items.some((x) => x.id === item.id)) {
      items.push(item);
    }
  };

  // Detect domain requirements honestly without adding fluff
  const isEcommerce = /e[-\s]?commerce|shop|store|marketplace|duka|cart|checkout/i.test(combinedPrompt) ||
    existingMap.has('ecom-cart');
  const isAuth = /auth|login|signup|account|usajili|akaunti|rbac|role/i.test(combinedPrompt) ||
    existingMap.has('auth-flow');
  const isPayments = /payment|checkout|stripe|palmpesa|azampay|selcom|malipo|billing/i.test(combinedPrompt) ||
    existingMap.has('payments-flow');
  const isAdmin = /admin|dashboard|manage|analytics|ripoti/i.test(combinedPrompt) ||
    existingMap.has('admin-dashboard');
  const isDb = /database|postgres|supabase|sql|schema|table|persist|crud|storage/i.test(combinedPrompt) ||
    existingMap.has('db-schema');

  // Always check core frontend UI & responsive shell if there are frontend files
  pushUnique({
    id: 'core-ui',
    label: 'Primary user interface & navigation',
    category: 'frontend',
    priority: 'core',
    matcher: /(<main|<header|<nav|export\s+(default\s+)?function\s+App|return\s*\()/i,
  });

  if (isEcommerce) {
    pushUnique({
      id: 'ecom-storefront',
      label: 'Public storefront & product catalog',
      category: 'frontend',
      priority: 'core',
      matcher: /(product|catalog|storefront|price|inventory|item)/i,
    });
    pushUnique({
      id: 'ecom-cart',
      label: 'Shopping cart state & controls',
      category: 'frontend',
      priority: 'core',
      matcher: /(cart|basket|addToCart|removeFromCart|quantity)/i,
    });
    pushUnique({
      id: 'ecom-checkout',
      label: 'Checkout flow & order summary',
      category: 'payments',
      priority: 'core',
      matcher: /(checkout|placeOrder|orderSummary|shipping)/i,
    });
    pushUnique({
      id: 'ecom-orders',
      label: 'Order management & tracking',
      category: 'backend',
      priority: 'core',
      matcher: /(orders?|orderStatus|tracking|fulfillment)/i,
    });
  }

  if (isAuth || isEcommerce) {
    pushUnique({
      id: 'auth-flow',
      label: 'User authentication & account sessions',
      category: 'auth',
      priority: 'core',
      matcher: /(signIn|signUp|login|logout|password|session|authenticate|AuthProvider)/i,
    });
  }

  if (isAdmin || isEcommerce) {
    pushUnique({
      id: 'admin-dashboard',
      label: 'Admin dashboard & management views',
      category: 'admin',
      priority: isAdmin ? 'core' : 'recommended',
      matcher: /(admin|dashboard|management|analytics|overview)/i,
    });
  }

  if (isDb || isEcommerce || isPayments) {
    pushUnique({
      id: 'db-schema',
      label: 'Database schema & persistent storage',
      category: 'database',
      priority: 'core',
      matcher: /(CREATE\s+TABLE|pgTable|prisma\.|mongoose|sqlite|supabase|localStorage\.setItem)/i,
    });
  }

  if (isPayments || isEcommerce) {
    pushUnique({
      id: 'payments-flow',
      label: 'Payment gateway / checkout integration',
      category: 'payments',
      priority: isPayments ? 'core' : 'recommended',
      matcher: /(stripe|palmpesa|azampay|selcom|flutterwave|paypal|checkoutSession|paymentIntent|webhook)/i,
    });
  }

  pushUnique({
    id: 'security-baseline',
    label: 'Secret hygiene & safe input/output handling',
    category: 'security',
    priority: 'core',
    matcher: /(process\.env|zod|validate|escape|sanitize|helmet|parameterized)/i,
  });

  pushUnique({
    id: 'seo-meta',
    label: 'Document title, meta description & responsive viewport',
    category: 'seo',
    priority: 'recommended',
    matcher: /(<title>|meta\s+name=["']description["']|viewport)/i,
  });

  // Evaluate each requirement honestly against actual workspace files
  const result: RequirementChecklistItem[] = [];
  for (const spec of items) {
    const evidenceFiles: string[] = [];
    for (const f of params.files) {
      if (spec.matcher.test(f.content) || (spec.id === 'ecom-orders' && /order/i.test(f.path))) {
        evidenceFiles.push(f.path);
      }
      if (evidenceFiles.length >= 4) break;
    }

    const prev = existingMap.get(spec.id);
    let status: RequirementChecklistItem['status'] = 'pending';
    if (evidenceFiles.length > 0) {
      // Special honesty guard: localStorage alone is 'partial' for full backend DB requirements
      if (
        spec.id === 'db-schema' &&
        !params.files.some((f) => /(CREATE\s+TABLE|pgTable|prisma|mongoose|sqlite|supabase)/i.test(f.content))
      ) {
        status = 'partial';
      } else {
        status = 'implemented';
      }
    } else if (prev?.status === 'implemented' && params.files.length === 0) {
      status = 'implemented';
    }

    result.push({
      id: spec.id,
      label: spec.label,
      category: spec.category,
      priority: spec.priority,
      status,
      evidenceFiles,
      notes:
        status === 'partial'
          ? 'Currently uses browser storage only; connect PostgreSQL/Supabase for multi-user persistence.'
          : status === 'pending'
          ? 'Not yet detected in current workspace files.'
          : undefined,
    });
  }

  // Keep any custom user-added requirement items from previous checklist
  for (const prev of params.previous ?? []) {
    if (!result.some((r) => r.id === prev.id)) {
      result.push(prev);
    }
  }

  return result;
}

// ============================================================================
// F. ADVANCED SECURITY ENGINE
// ============================================================================
interface SecurityRule {
  id: string;
  severity: SecuritySeverity;
  category: SecurityAuditFinding['category'];
  regex: RegExp;
  message: string;
  remediation: string;
  frontendOnly?: boolean;
  backendOnly?: boolean;
}

const SECURITY_RULES: SecurityRule[] = [
  {
    id: 'exposed_openai_or_stripe_secret',
    severity: 'critical',
    category: 'secrets',
    regex: /\b(sk_live_[0-9A-Za-z]{12,}|rk_live_[0-9A-Za-z]{12,}|sk-proj-[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z]{32,})\b/,
    message: 'Live secret API key appears hardcoded in source code.',
    remediation: 'Remove the key immediately, rotate it with the provider, and load it from server-side process.env.',
  },
  {
    id: 'exposed_github_or_slack_token',
    severity: 'critical',
    category: 'secrets',
    regex: /\b(ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{25,}|xox[baprs]-[0-9A-Za-z-]{16,})\b/,
    message: 'Hardcoded GitHub or Slack access token detected.',
    remediation: 'Revoke this token and store secrets only in server environment variables.',
  },
  {
    id: 'exposed_private_key',
    severity: 'critical',
    category: 'secrets',
    regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    message: 'Private cryptographic key embedded in project files.',
    remediation: 'Remove the private key file/string immediately, rotate credentials, and inject at runtime.',
  },
  {
    id: 'exposed_google_key_pattern',
    severity: 'high',
    category: 'secrets',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
    message: 'Google API key detected directly in source code.',
    remediation: 'Restrict browser keys by HTTP referrer or move server-only keys to backend process.env.',
  },
  {
    id: 'unsafe_dynamic_eval',
    severity: 'critical',
    category: 'injection',
    regex: /\b(eval\s*\(|new\s+Function\s*\()/,
    message: 'Dynamic code execution (eval / new Function) detected.',
    remediation: 'Replace dynamic evaluation with safe data parsing or explicit logic.',
  },
  {
    id: 'sql_template_interpolation',
    severity: 'critical',
    category: 'database',
    regex: /(SELECT|INSERT|UPDATE|DELETE)\b[^;\n`"']*\$\{[^}]+\}/i,
    message: 'Potential SQL injection via string template interpolation.',
    remediation: 'Use parameterized queries or Drizzle/ORM query builders.',
  },
  {
    id: 'frontend_service_role_key',
    severity: 'critical',
    category: 'database',
    regex: /(SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE|FIREBASE_PRIVATE_KEY|DATABASE_URL)/,
    message: 'Privileged server/database credential referenced in client-side code.',
    remediation: 'Move all admin/database credentials strictly to backend server routes.',
    frontendOnly: true,
  },
  {
    id: 'raw_html_dangerously_set',
    severity: 'high',
    category: 'xss',
    regex: /\bdangerouslySetInnerHTML\b/,
    message: 'dangerouslySetInnerHTML used — vulnerable to XSS if input is untrusted.',
    remediation: 'Use safe JSX bindings or sanitize HTML with DOMPurify before rendering.',
  },
  {
    id: 'direct_innerhtml_assignment',
    severity: 'high',
    category: 'xss',
    regex: /\.innerHTML\s*=/,
    message: 'Direct innerHTML assignment detected.',
    remediation: 'Use textContent or safe React/DOM element rendering instead.',
  },
  {
    id: 'wildcard_cors_credentials',
    severity: 'high',
    category: 'config',
    regex: /Access-Control-Allow-Origin['"`]\s*,\s*['"`]\*['"`]/i,
    message: 'Permissive wildcard CORS header configured.',
    remediation: 'Restrict CORS origins to an explicit allowlist of trusted domains.',
  },
  {
    id: 'hardcoded_password_literal',
    severity: 'high',
    category: 'auth',
    regex: /\b(password|adminPassword|jwtSecret|sessionSecret)\s*[:=]\s*['"`](?!placeholder|example|your-|process\.env|'')[^'"`]{6,}['"`]/i,
    message: 'Possible hardcoded password or signing secret literal detected.',
    remediation: 'Read passwords and signing secrets exclusively from environment variables.',
  },
  {
    id: 'unsafe_file_upload_no_check',
    severity: 'medium',
    category: 'uploads',
    regex: /multer\(\s*\)/,
    message: 'File upload handler initialized without visible fileSize or MIME limits.',
    remediation: 'Configure limits.fileSize and strict MIME/extension allowlists on upload handlers.',
    backendOnly: true,
  },
  {
    id: 'insecure_http_api_url',
    severity: 'medium',
    category: 'config',
    regex: /fetch\(\s*['"`]http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0)/i,
    message: 'Plain HTTP request to an external host detected.',
    remediation: 'Use HTTPS URLs for all external API communications.',
  },
  {
    id: 'disabled_tls_verify',
    severity: 'medium',
    category: 'config',
    regex: /NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"`]?0/,
    message: 'TLS certificate verification disabled.',
    remediation: 'Remove NODE_TLS_REJECT_UNAUTHORIZED=0 so HTTPS certificates are properly verified.',
  },
  {
    id: 'client_auth_bypass_hint',
    severity: 'low',
    category: 'access_control',
    regex: /localStorage\.getItem\(\s*['"`](isAdmin|role|userRole)['"`]\s*\)/i,
    message: 'Client-side localStorage used for role/admin check.',
    remediation: 'Always enforce admin and role checks on the server using verified sessions.',
    frontendOnly: true,
  },
];

function isFrontendPath(filePath: string): boolean {
  return /(^|\/)(client|components|pages|app|public)\//i.test(filePath) ||
    /\.(tsx|jsx|html)$/i.test(filePath);
}

function isBackendPath(filePath: string): boolean {
  return /(^|\/)(server|api|routes|controllers|middleware|services)\//i.test(filePath) &&
    !/client\//i.test(filePath);
}

export function runComprehensiveSecurityAudit(files: VirtualFile[]): SecurityAuditReport {
  const findings: SecurityAuditFinding[] = [];
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };

  for (const file of files) {
    if (!file.content || /\.(png|jpg|jpeg|webp|gif|svg|ico|woff2?|pdf)$/i.test(file.path)) continue;
    // Skip checking example env files for placeholder rules
    if (/\.env\.example$/i.test(file.path)) continue;

    const front = isFrontendPath(file.path);
    const back = isBackendPath(file.path);

    for (const rule of SECURITY_RULES) {
      if (rule.frontendOnly && !front) continue;
      if (rule.backendOnly && !back) continue;

      const match = rule.regex.exec(file.content);
      if (!match) continue;

      const line = lineOfIndex(file.content, match.index);
      counts[rule.severity] += 1;
      findings.push({
        id: `${rule.id}_${crypto.createHash('sha1').update(`${file.path}:${line}:${rule.id}`).digest('hex').slice(0, 8)}`,
        rule: rule.id,
        severity: rule.severity,
        category: rule.category,
        file: file.path,
        line,
        message: rule.message,
        remediation: rule.remediation,
      });
    }
  }

  const penalty =
    counts.critical * 30 + counts.high * 12 + counts.medium * 5 + counts.low * 2;
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return {
    scannedFiles: files.length,
    passed: counts.critical === 0 && counts.high === 0,
    blocksDeploy: counts.critical > 0,
    score,
    counts,
    findings: findings.slice(0, 60),
    scannedAt: new Date().toISOString(),
  };
}

// ============================================================================
// E. REAL ROUTE, LINK & BROWSER CHECK ENGINE (Honest reporting!)
// ============================================================================
export function runRealRouteAndLinkCheck(files: VirtualFile[]): BrowserCheckReport {
  const pagesDetected: string[] = [];
  const routesSet = new Set<string>(['/']);
  const internalLinks: Array<{ sourceFile: string; target: string }> = [];
  let formsDetected = 0;
  let authFlowsDetected = false;
  let responsiveClassesPresent = false;

  for (const file of files) {
    const c = file.content || '';
    if (/(pages?|views?|screens?)\/[^/]+\.(tsx|jsx|html)$/i.test(file.path)) {
      pagesDetected.push(file.path);
    }
    if (/\.html$/i.test(file.path) && !pagesDetected.includes(file.path)) {
      pagesDetected.push(file.path);
      const htmlRoute = file.path.replace(/^public\//, '').replace(/index\.html$/i, '');
      routesSet.add(`/${htmlRoute.replace(/^\/+/, '')}`);
    }

    // Extract React/Router path definitions
    const routeRegex = /path\s*=\s*["'`](\/[^"'`*]*)["'`]/g;
    let rm: RegExpExecArray | null;
    while ((rm = routeRegex.exec(c)) !== null) {
      routesSet.add(rm[1]);
    }

    // Extract internal href / to links
    const linkRegex = /(?:href|to)\s*=\s*["'`](\/[a-zA-Z0-9/_-]{0,80})["'`]/g;
    let lm: RegExpExecArray | null;
    while ((lm = linkRegex.exec(c)) !== null) {
      const target = lm[1];
      if (!target.startsWith('/api/') && !target.startsWith('/assets/') && !/\.(png|jpg|svg|ico|css|js|webp)$/i.test(target)) {
        internalLinks.push({ sourceFile: file.path, target });
      }
    }

    formsDetected += (c.match(/<form\b/gi) || []).length;
    if (/(signIn|signUp|login|logout|useAuth|AuthContext)/i.test(c)) {
      authFlowsDetected = true;
    }
    if (/\b(sm:|md:|lg:|xl:|@media\s*\()/i.test(c)) {
      responsiveClassesPresent = true;
    }
  }

  const routesDetected = Array.from(routesSet).slice(0, 40);
  const brokenInternalLinks: BrowserCheckReport['brokenInternalLinks'] = [];
  if (routesDetected.length > 1) {
    for (const link of internalLinks) {
      const cleanTarget = link.target.split('?')[0].split('#')[0] || '/';
      const matches = routesDetected.some(
        (r) => r === cleanTarget || (r.includes(':') && cleanTarget.startsWith(r.split(':')[0]))
      );
      if (!matches && cleanTarget !== '/') {
        brokenInternalLinks.push({
          sourceFile: link.sourceFile,
          target: cleanTarget,
          reason: 'No matching route declaration detected in project files.',
        });
      }
    }
  }

  return {
    headlessBrowserAvailable: false,
    mode: 'static_route_analysis',
    statusNote:
      'Headless browser automation (Playwright/Chromium) is not installed on this server runtime. Performed real static analysis of routes, internal links, forms, auth flows, and responsive breakpoints instead — zero simulated browser clicks or screenshots reported.',
    pagesDetected: pagesDetected.slice(0, 30),
    routesDetected,
    internalLinksChecked: internalLinks.length,
    brokenInternalLinks: brokenInternalLinks.slice(0, 20),
    formsDetected,
    authFlowsDetected,
    responsiveClassesPresent,
    checkedAt: new Date().toISOString(),
  };
}

// ============================================================================
// K. PERFORMANCE & QUALITY ENGINE
// ============================================================================
export function runProjectQualityAudit(params: {
  files: VirtualFile[];
  securityAudit: SecurityAuditReport;
  browserCheck: BrowserCheckReport;
  validation?: SandboxExecutionResult;
}): QualityAuditReport {
  const { files, securityAudit, browserCheck, validation } = params;
  const htmlFiles = files.filter((f) => /\.html$/i.test(f.path));
  const codeFiles = files.filter((f) => /\.(ts|tsx|js|jsx|py|php|go)$/i.test(f.path));
  const totalBytes = files.reduce((sum, f) => sum + f.content.length, 0);

  // 1. Performance
  let perfScore = 92;
  const perfRecs: string[] = [];
  const hugeFiles = codeFiles.filter((f) => f.content.length > 35_000);
  if (hugeFiles.length > 0) {
    perfScore -= Math.min(25, hugeFiles.length * 8);
    perfRecs.push(`Split large file(s) for faster loading and editing: ${hugeFiles.map((f) => f.path).slice(0, 3).join(', ')}.`);
  }
  const hasImgLazy = files.some((f) => /loading=["']lazy["']/i.test(f.content));
  const hasManyImgs = files.reduce((n, f) => n + (f.content.match(/<img\b/gi) || []).length, 0) > 4;
  if (hasManyImgs && !hasImgLazy) {
    perfScore -= 10;
    perfRecs.push('Add loading="lazy" to below-the-fold images.');
  }
  if (totalBytes > 600_000) {
    perfScore -= 10;
    perfRecs.push('Consider code-splitting large routes and compressing embedded assets.');
  }

  // 2. Accessibility
  let a11yScore = 90;
  const a11yRecs: string[] = [];
  const imgsWithoutAlt = files.reduce((n, f) => {
    const imgs = f.content.match(/<img\b[^>]*>/gi) || [];
    return n + imgs.filter((tag) => !/\balt\s*=/i.test(tag)).length;
  }, 0);
  if (imgsWithoutAlt > 0) {
    a11yScore -= Math.min(25, imgsWithoutAlt * 5);
    a11yRecs.push(`Add alt attributes to ${imgsWithoutAlt} image element(s).`);
  }
  const hasAria = files.some((f) => /aria-label|role=/i.test(f.content));
  if (codeFiles.length > 0 && !hasAria) {
    a11yScore -= 10;
    a11yRecs.push('Add aria-label attributes to icon-only buttons and landmark roles.');
  }
  const hasLangAttr = htmlFiles.length === 0 || htmlFiles.some((f) => /<html[^>]+lang=/i.test(f.content));
  if (!hasLangAttr) {
    a11yScore -= 10;
    a11yRecs.push('Add lang="en" (or primary language) on <html>.');
  }

  // 3. SEO
  let seoScore = 88;
  const seoRecs: string[] = [];
  const hasTitle = htmlFiles.length === 0 || htmlFiles.some((f) => /<title>[^<]+<\/title>/i.test(f.content));
  const hasMetaDesc = htmlFiles.length === 0 || htmlFiles.some((f) => /meta\s+name=["']description["']/i.test(f.content));
  const hasOg = htmlFiles.length === 0 || htmlFiles.some((f) => /property=["']og:title["']/i.test(f.content));
  if (!hasTitle) {
    seoScore -= 25;
    seoRecs.push('Add a descriptive <title> tag in index.html.');
  }
  if (!hasMetaDesc) {
    seoScore -= 20;
    seoRecs.push('Add a <meta name="description"> tag for search engines.');
  }
  if (!hasOg) {
    seoScore -= 10;
    seoRecs.push('Add OpenGraph (og:title, og:description) tags for link previews.');
  }

  // 4. Mobile Responsiveness
  let respScore = browserCheck.responsiveClassesPresent ? 92 : 62;
  const respRecs: string[] = [];
  const hasViewport = htmlFiles.length === 0 || htmlFiles.some((f) => /name=["']viewport["']/i.test(f.content));
  if (!hasViewport) {
    respScore -= 20;
    respRecs.push('Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.');
  }
  if (!browserCheck.responsiveClassesPresent) {
    respRecs.push('Add responsive breakpoint rules (sm:/md:/lg: or @media queries) for mobile screens.');
  }

  // 5. Database Efficiency
  const hasDbCode = files.some((f) => /(CREATE\s+TABLE|pgTable|SELECT\s+\*|prisma\.|sqlite)/i.test(f.content));
  let dbScore = hasDbCode ? 88 : 80;
  const dbRecs: string[] = [];
  if (hasDbCode) {
    if (files.some((f) => /SELECT\s+\*\s+FROM/i.test(f.content))) {
      dbScore -= 12;
      dbRecs.push('Select explicit columns instead of SELECT * for high-traffic queries.');
    }
    if (!files.some((f) => /CREATE\s+INDEX|index\(/i.test(f.content))) {
      dbScore -= 8;
      dbRecs.push('Add database indexes on frequently queried foreign keys and lookup columns.');
    }
  } else {
    dbRecs.push('No backend database schema detected yet (using client/in-memory state).');
  }

  // 6. Code Maintainability
  let maintScore = 90;
  const maintRecs: string[] = [];
  if (codeFiles.length <= 2 && totalBytes > 12_000) {
    maintScore -= 20;
    maintRecs.push('Separate UI components, state hooks, and API services into focused modules.');
  }
  const hasReadme = files.some((f) => /^readme\.md$/i.test(f.path));
  if (!hasReadme) {
    maintScore -= 8;
    maintRecs.push('Add a README.md documenting setup, environment variables, and scripts.');
  }

  // 7. Security (directly from Security Engine!)
  const secScore = securityAudit.score;
  const secRecs = securityAudit.findings.slice(0, 3).map((f) => `${f.file}: ${f.remediation}`);

  // 8. Reliability (directly from real validation + link check!)
  let relScore = validation ? (validation.success ? 95 : 42) : 72;
  const relRecs: string[] = [];
  if (validation && !validation.success) {
    relRecs.push('Resolve remaining build/validation errors reported by the sandbox.');
  } else if (!validation) {
    relRecs.push('Run sandbox validation to verify syntax and runtime behavior.');
  }
  if (browserCheck.brokenInternalLinks.length > 0) {
    relScore -= Math.min(20, browserCheck.brokenInternalLinks.length * 5);
    relRecs.push(`Fix ${browserCheck.brokenInternalLinks.length} internal link(s) without matching route declarations.`);
  }

  const toStatus = (s: number): QualityCategoryScore['status'] =>
    s >= 80 ? 'good' : s >= 60 ? 'needs_attention' : 'critical';

  const categories: QualityCategoryScore[] = [
    {
      category: 'performance',
      label: 'Performance',
      score: Math.max(0, perfScore),
      status: toStatus(perfScore),
      evidence: `${files.length} file(s), ${Math.round(totalBytes / 1024)} KB total source`,
      recommendations: perfRecs,
    },
    {
      category: 'accessibility',
      label: 'Accessibility',
      score: Math.max(0, a11yScore),
      status: toStatus(a11yScore),
      evidence: `${imgsWithoutAlt} image(s) missing alt text; ARIA ${hasAria ? 'present' : 'not detected'}`,
      recommendations: a11yRecs,
    },
    {
      category: 'seo',
      label: 'SEO',
      score: Math.max(0, seoScore),
      status: toStatus(seoScore),
      evidence: `title: ${hasTitle ? 'yes' : 'no'}, meta description: ${hasMetaDesc ? 'yes' : 'no'}, OG: ${hasOg ? 'yes' : 'no'}`,
      recommendations: seoRecs,
    },
    {
      category: 'responsiveness',
      label: 'Mobile Responsiveness',
      score: Math.max(0, respScore),
      status: toStatus(respScore),
      evidence: `Responsive breakpoints: ${browserCheck.responsiveClassesPresent ? 'detected' : 'not detected'}; viewport: ${hasViewport ? 'yes' : 'no'}`,
      recommendations: respRecs,
    },
    {
      category: 'database',
      label: 'Database Efficiency',
      score: Math.max(0, dbScore),
      status: toStatus(dbScore),
      evidence: hasDbCode ? 'Database schema/queries detected' : 'Frontend-only / no DB schema',
      recommendations: dbRecs,
    },
    {
      category: 'maintainability',
      label: 'Maintainability',
      score: Math.max(0, maintScore),
      status: toStatus(maintScore),
      evidence: `${codeFiles.length} code module(s); README: ${hasReadme ? 'present' : 'missing'}`,
      recommendations: maintRecs,
    },
    {
      category: 'security',
      label: 'Security',
      score: secScore,
      status: toStatus(secScore),
      evidence: `${securityAudit.counts.critical} critical, ${securityAudit.counts.high} high, ${securityAudit.counts.medium} medium`,
      recommendations: secRecs,
    },
    {
      category: 'reliability',
      label: 'Reliability',
      score: Math.max(0, relScore),
      status: toStatus(relScore),
      evidence: validation
        ? `Validation: ${validation.success ? 'passed' : 'failed'} (${validation.durationMs}ms)`
        : 'Static checks complete; live sandbox run pending',
      recommendations: relRecs,
    },
  ];

  const overallScore = Math.round(
    categories.reduce((sum, c) => sum + c.score, 0) / categories.length
  );
  const grade: QualityAuditReport['grade'] =
    overallScore >= 90 ? 'A' : overallScore >= 80 ? 'B' : overallScore >= 70 ? 'C' : overallScore >= 60 ? 'D' : 'F';

  return {
    overallScore,
    grade,
    categories,
    evaluatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// 11. HUMAN APPROVAL & SAFETY CONTROLS
// ============================================================================
export function detectApprovalRequirements(
  prompt: string,
  files: VirtualFile[],
  mode: string
): ApprovalRequirement[] {
  const out: ApprovalRequirement[] = [];
  const lower = prompt.toLowerCase();

  if (/\b(drop\s+table|truncate\s+table|delete\s+from\s+\w+\s*;|wipe\s+database|reset\s+production\s+db)\b/i.test(lower) ||
      files.some((f) => /\b(DROP\s+TABLE|TRUNCATE\s+TABLE)\b/i.test(f.content))) {
    out.push({
      type: 'destructive_db',
      severity: 'critical',
      title: 'Destructive Database Change Detected',
      reason: 'DROP/TRUNCATE operations can permanently erase user data. Back up the database and approve explicitly.',
    });
  }
  if (/\b(delete\s+(all|user|customer|production)\s+data|remove\s+all\s+accounts)\b/i.test(lower)) {
    out.push({
      type: 'delete_data',
      severity: 'critical',
      title: 'User Data Deletion Requires Approval',
      reason: 'Bulk deletion of user data cannot be undone automatically.',
    });
  }
  if (mode !== 'chat' && /\b(publish|deploy\s+to\s+production|go\s+live|push\s+live)\b/i.test(lower)) {
    out.push({
      type: 'production_deploy',
      severity: 'warning',
      title: 'Production Deployment Approval',
      reason: 'Review security audit and quality report before publishing live.',
    });
  }
  if (/\b(change\s+billing|update\s+subscription|charge\s+customer|refund)\b/i.test(lower)) {
    out.push({
      type: 'billing_change',
      severity: 'critical',
      title: 'Billing or Subscription Action',
      reason: 'Billing changes affect real customer charges and require human confirmation.',
    });
  }
  if (/\b(send\s+email\s+to\s+all|broadcast\s+sms|notify\s+all\s+customers|mass\s+email)\b/i.test(lower)) {
    out.push({
      type: 'external_comms',
      severity: 'warning',
      title: 'Real Customer Communication',
      reason: 'Sending bulk emails or SMS to real customers requires explicit confirmation.',
    });
  }
  if (/\b(provision\s+paid|upgrade\s+server|buy\s+domain|enable\s+paid\s+tier)\b/i.test(lower)) {
    out.push({
      type: 'paid_service',
      severity: 'warning',
      title: 'Potential External Cost',
      reason: 'Provisioning external infrastructure or domains may incur billing charges.',
    });
  }

  return out;
}

// ============================================================================
// J. MODEL ROUTING SUMMARY (Brand-safe labels, honest status!)
// ============================================================================
export function buildModelRoutingSummary(params: {
  geminiReady: boolean;
  externalCoderReady: boolean;
  multiAgentEnabled: boolean;
}): ModelRoutingRoleEntry[] {
  const anyReady = params.geminiReady || params.externalCoderReady;
  const fallbackConfigured = params.geminiReady && params.externalCoderReady;
  return [
    {
      role: 'planning',
      assignedLabel: params.geminiReady ? 'SELVIX Architect' : 'Unavailable',
      fallbackConfigured,
      status: params.geminiReady ? 'ready' : 'unavailable',
    },
    {
      role: 'coding',
      assignedLabel: anyReady ? 'SELVIX AI Coder' : 'Unavailable',
      fallbackConfigured,
      status: anyReady ? 'ready' : 'unavailable',
    },
    {
      role: 'review',
      assignedLabel: 'Static Security & Quality Engine',
      fallbackConfigured: true,
      status: 'ready',
    },
    {
      role: 'debugging',
      assignedLabel: params.geminiReady ? 'SELVIX Debugger' : 'Unavailable',
      fallbackConfigured: false,
      status: params.geminiReady ? 'ready' : 'unavailable',
    },
    {
      role: 'testing',
      assignedLabel: 'Sandbox Validator & Route Analyzer',
      fallbackConfigured: true,
      status: 'ready',
    },
    {
      role: 'documentation',
      assignedLabel: anyReady ? 'SELVIX AI Writer' : 'Unavailable',
      fallbackConfigured,
      status: anyReady ? 'ready' : 'unavailable',
    },
  ];
}

// ============================================================================
// 12. FINAL AUTONOMOUS COMPLETION REPORT
// ============================================================================
export function buildCompletionReport(params: {
  files: VirtualFile[];
  checklist: RequirementChecklistItem[];
  securityAudit: SecurityAuditReport;
  browserCheck: BrowserCheckReport;
  validation?: SandboxExecutionResult;
}): CompletionReportDTO {
  const { files, checklist, securityAudit, browserCheck, validation } = params;
  const featuresCompleted = checklist.filter((i) => i.status === 'implemented').map((i) => i.label);
  const featuresPending = checklist.filter((i) => i.status !== 'implemented').map((i) => i.label);
  const backendImplemented = files.some((f) => isBackendPath(f.path));
  const databaseImplemented = files.some((f) => /(CREATE\s+TABLE|pgTable|prisma|mongoose|sqlite)/i.test(f.content));
  const documentationPresent = files.some((f) => /^readme\.md$/i.test(f.path));
  const buildVerified = Boolean(validation?.success);
  const securityPassed = !securityAudit.blocksDeploy;

  const diagErrors = validation ? validation.diagnostics.filter((d) => d.severity === 'error').length : 0;
  const testsPassed = (buildVerified ? 1 : 0) + (securityPassed ? 1 : 0) + (browserCheck.brokenInternalLinks.length === 0 ? 1 : 0);
  const testsFailed = (validation && !validation.success ? Math.max(1, diagErrors) : 0) +
    (securityAudit.blocksDeploy ? securityAudit.counts.critical : 0) +
    (browserCheck.brokenInternalLinks.length > 0 ? 1 : 0);

  const knownLimitations: string[] = [];
  if (!browserCheck.headlessBrowserAvailable) {
    knownLimitations.push('Live headless browser click/screenshot automation is not installed on this runtime; route and link checks used static analysis.');
  }
  if (!validation) {
    knownLimitations.push('Build has not yet been executed in the server validation sandbox.');
  }
  if (!documentationPresent) {
    knownLimitations.push('No README.md documentation file detected in workspace.');
  }
  if (featuresPending.length > 0) {
    knownLimitations.push(`${featuresPending.length} checklist requirement(s) remain pending or partial.`);
  }
  if (!securityPassed) {
    knownLimitations.push(`${securityAudit.counts.critical} critical security finding(s) block automatic deployment.`);
  }

  return {
    readyForProduction: buildVerified && securityPassed && featuresPending.filter((p) =>
      checklist.some((c) => c.label === p && c.priority === 'core')
    ).length === 0,
    featuresCompleted,
    featuresPending,
    pagesCreated: browserCheck.pagesDetected,
    backendImplemented,
    databaseImplemented,
    buildVerified,
    securityPassed,
    testsPassed,
    testsFailed,
    knownLimitations,
    documentationPresent,
    generatedAt: new Date().toISOString(),
  };
}
