import type { SolutionPageDTO } from '../types/models.ts';

export const DEFAULT_SOLUTIONS_PAGES: SolutionPageDTO[] = [
  {
    slug: 'for-work',
    menuLabel: 'Selvix for Work',
    menuDescription: 'Build internal tools, customer portals, and business software.',
    isActive: true,
    sortOrder: 0,
    heroBadge: 'Selvix for Work',
    heroTitle: 'Build the software that runs your business',
    heroSubtitle:
      'Describe what your team needs and build it with Selvix: full-stack software on your data, behind a login, connected to the tools you already run.',
    primaryCtaText: 'Get started',
    secondaryCtaText: 'Book a demo',
    heroImageUrl: '',
    heroLeftTopImageUrl: '',
    heroLeftBottomImageUrl: '',
    heroRightTopImageUrl: '',
    heroRightBottomImageUrl: '',
    trustedHeading: 'The world’s leading companies already build with Selvix',
    trustedCompanies: [
      { id: 'c1', name: 'Stripe', glyph: 'stripe', logoUrl: '' },
      { id: 'c2', name: 'GitHub', glyph: 'github', logoUrl: '' },
      { id: 'c3', name: 'Supabase', glyph: 'supabase', logoUrl: '' },
      { id: 'c4', name: 'Shopify', glyph: 'shopify', logoUrl: '' },
      { id: 'c5', name: 'Notion', glyph: 'notion', logoUrl: '' },
      { id: 'c6', name: 'Slack', glyph: 'slack', logoUrl: '' },
      { id: 'c7', name: 'Google', glyph: 'google', logoUrl: '' },
      { id: 'c8', name: 'AzamPay', glyph: 'azampay', logoUrl: '' },
    ],
    showcaseCards: [
      {
        id: 'customer-success',
        title: 'Customer success',
        description: 'Know which account is slipping before the QBR.',
        imageUrl: '',
        mockupVariant: 'renewal-radar',
        promptTemplate:
          'Build a Customer Success Renewal Radar dashboard tracking renewing ARR, at-risk accounts, account health scores, and QBR bookings',
      },
      {
        id: 'product',
        title: 'Product',
        description: 'Tie every feature request to the accounts and revenue behind it.',
        imageUrl: '',
        mockupVariant: 'feedback-hub',
        promptTemplate:
          'Create a Product Feedback Hub linking customer feature requests to account revenue impact, status filters, and roadmap actions',
      },
      {
        id: 'design-system',
        title: 'Design system',
        description: 'Turn your component library into live, copy-ready product UI.',
        imageUrl: '',
        mockupVariant: 'design-system',
        promptTemplate:
          'Build an interactive Design System documentation portal with live component states, prop tables, and copyable code snippets',
      },
    ],
    workflowBuildTitle: 'Build',
    workflowBuildDescription:
      'Every team can ship the tools they need. The person closest to the problem describes it, and Selvix helps build it as deployed software.',
    workflowBuildPromptPlaceholder: 'Ask Selvix...',
    workflowBuildImageUrl: '',
    workflowRunTitle: 'Run',
    workflowRunDescription:
      'Hosting, logins, and roles are built in, so what your team ships is ready for the rest of the company.',
    workflowGovernTitle: 'Govern',
    workflowGovernDescription:
      'One view of every app in the company, with security scans, Enterprise audit logs, and access your admins control.',
    connectorsHeading: 'Start with 100+ connectors. Extend with MCP.',
    connectorsCtaText: 'Explore connectors',
    connectorsImageUrl: '',
    securityHeading: 'Security built in, controls you set',
    securityItems: [
      {
        id: 'sec-data',
        icon: 'lock',
        title: 'On your data',
        description:
          'Connect apps to the data you already have, like your warehouse, instead of copying it into another tool.',
        imageUrl: '',
      },
      {
        id: 'sec-rbac',
        icon: 'shield',
        title: 'Workspace access & roles',
        description:
          'Every app runs behind authenticated workspace logins, granular role permissions, and verified collaborator invites.',
        imageUrl: '',
      },
      {
        id: 'sec-rls',
        icon: 'database',
        title: 'PostgreSQL RLS & private hosting',
        description:
          'Row-level isolation, encrypted API secrets, and custom SSL domains protect every internal app in production.',
        imageUrl: '',
      },
    ],
  },
  {
    slug: 'online-stores',
    menuLabel: 'Online Stores & M-Pesa Checkout',
    menuDescription: 'Launch full-stack storefronts with mobile money and global card payments.',
    isActive: true,
    sortOrder: 1,
    heroBadge: 'Selvix Commerce',
    heroTitle: 'Launch stores built for local and global checkout',
    heroSubtitle:
      'Describe your catalog, delivery zones, and checkout flow—Selvix generates storefront UI, order management, and mobile money readiness in minutes.',
    primaryCtaText: 'Start building store',
    secondaryCtaText: 'Book a demo',
    heroImageUrl: '',
    trustedHeading: 'Powering fast-growing commerce teams across Africa & beyond',
    trustedCompanies: [
      { id: 'c1', name: 'Shopify', glyph: 'shopify', logoUrl: '' },
      { id: 'c2', name: 'Stripe', glyph: 'stripe', logoUrl: '' },
      { id: 'c3', name: 'PayPal', glyph: 'paypal', logoUrl: '' },
      { id: 'c4', name: 'AzamPay', glyph: 'azampay', logoUrl: '' },
      { id: 'c5', name: 'Supabase', glyph: 'supabase', logoUrl: '' },
      { id: 'c6', name: 'Google', glyph: 'google', logoUrl: '' },
    ],
    showcaseCards: [
      {
        id: 'commerce-pos',
        title: 'Live inventory & multi-currency orders',
        description: 'Track M-Pesa, Mixx by Yas, and card settlements in real time.',
        imageUrl: '',
        mockupVariant: 'commerce-pos',
        promptTemplate:
          'Build an e-commerce store and merchant order dashboard with product variants, shopping cart, and M-Pesa & Stripe checkout',
      },
      {
        id: 'feedback-orders',
        title: 'Customer requests & order support',
        description: 'See every buyer message tied directly to order value and fulfillment status.',
        imageUrl: '',
        mockupVariant: 'feedback-hub',
        promptTemplate:
          'Build a merchant customer support hub linked to customer orders, refunds, and delivery tracking',
      },
    ],
    workflowBuildTitle: 'Build',
    workflowBuildDescription:
      'Go from product idea to a live catalog, cart, and merchant admin panel using plain language prompts.',
    workflowBuildPromptPlaceholder: 'Describe your store & checkout...',
    workflowBuildImageUrl: '',
    workflowRunTitle: 'Run',
    workflowRunDescription:
      'Instant subdomain hosting, customer accounts, and real-time analytics work out of the box.',
    workflowGovernTitle: 'Govern',
    workflowGovernDescription:
      'Manage team staff access, settlement webhooks, and exportable order ledgers in one place.',
    connectorsHeading: 'Connect payment rails, spreadsheets & webhooks.',
    connectorsCtaText: 'Explore connectors',
    connectorsImageUrl: '',
    securityHeading: 'Security built in, controls you set',
    securityItems: [
      {
        id: 'sec-pay',
        icon: 'lock',
        title: 'Verified payment webhooks',
        description:
          'All merchant keys stay encrypted on the server—never exposed inside browser bundles.',
        imageUrl: '',
      },
      {
        id: 'sec-orders',
        icon: 'database',
        title: 'Protected customer ledgers',
        description:
          'Keep buyer order history and receipts scoped cleanly by tenant and workspace role.',
        imageUrl: '',
      },
    ],
  },
  {
    slug: 'internal-tools',
    menuLabel: 'SaaS Dashboards & Internal Tools',
    menuDescription: 'Ship ops consoles, analytics views, and multi-tenant workflows fast.',
    isActive: true,
    sortOrder: 2,
    heroBadge: 'Internal Tools & SaaS',
    heroTitle: 'Replace messy spreadsheets with custom ops software',
    heroSubtitle:
      'Turn operational workflows into fast, role-gated web apps connected directly to your databases, APIs, and Google Workspace tools.',
    primaryCtaText: 'Get started',
    secondaryCtaText: 'Book a demo',
    heroImageUrl: '',
    trustedHeading: 'Trusted by product, finance, and operations teams',
    trustedCompanies: [
      { id: 'c1', name: 'PostgreSQL', glyph: 'supabase', logoUrl: '' },
      { id: 'c2', name: 'GitHub', glyph: 'github', logoUrl: '' },
      { id: 'c3', name: 'Slack', glyph: 'slack', logoUrl: '' },
      { id: 'c4', name: 'Notion', glyph: 'notion', logoUrl: '' },
      { id: 'c5', name: 'Figma', glyph: 'figma', logoUrl: '' },
      { id: 'c6', name: 'OpenAI', glyph: 'openai', logoUrl: '' },
    ],
    showcaseCards: [
      {
        id: 'ops-metrics',
        title: 'Executive KPI & payout monitoring',
        description: 'Spot bottlenecks across regions, queues, and team SLAs immediately.',
        imageUrl: '',
        mockupVariant: 'ops-metrics',
        promptTemplate:
          'Create an executive operations & payout monitoring dashboard with daily KPIs, queue alerts, and team permissions',
      },
      {
        id: 'renewal-health',
        title: 'Account health & retention radar',
        description: 'Monitor client usage drops and schedule interventions before churn happens.',
        imageUrl: '',
        mockupVariant: 'renewal-radar',
        promptTemplate:
          'Build an account health and retention dashboard with cohort charts and risk alerts',
      },
    ],
    workflowBuildTitle: 'Build',
    workflowBuildDescription:
      'Ops managers and engineers collaborate inside one prompt-driven studio with instant live preview and code export.',
    workflowBuildPromptPlaceholder: 'Describe the internal tool you need...',
    workflowBuildImageUrl: '',
    workflowRunTitle: 'Run',
    workflowRunDescription:
      'Automated builds, live previews, and workspace authentication deploy in seconds.',
    workflowGovernTitle: 'Govern',
    workflowGovernDescription:
      'Granular roles, audit trails, and centralized API management keep every internal tool compliant.',
    connectorsHeading: 'Start with 100+ connectors. Extend with MCP.',
    connectorsCtaText: 'Explore connectors',
    connectorsImageUrl: '',
    securityHeading: 'Security built in, controls you set',
    securityItems: [
      {
        id: 'sec-data',
        icon: 'lock',
        title: 'On your data',
        description:
          'Query existing warehouses, Google Sheets, and REST endpoints without duplicating sensitive records.',
        imageUrl: '',
      },
      {
        id: 'sec-keys',
        icon: 'key',
        title: 'Centralized secret vault',
        description:
          'Rotate API keys and manage OAuth integrations once across your entire engineering team.',
        imageUrl: '',
      },
    ],
  },
  {
    slug: 'agencies',
    menuLabel: 'Corporate & Agency Websites',
    menuDescription: 'Deliver client web apps, custom domains, and white-label packages fast.',
    isActive: true,
    sortOrder: 3,
    heroBadge: 'Agencies & Studios',
    heroTitle: 'Deliver client websites and portals in days, not months',
    heroSubtitle:
      'Impress every client with custom branding, clean React + TypeScript exports, zero-watermark white-label hosting, and instant collaborator handoff.',
    primaryCtaText: 'Get started',
    secondaryCtaText: 'Book a demo',
    heroImageUrl: '',
    trustedHeading: 'Built for modern digital agencies & freelance studios',
    trustedCompanies: [
      { id: 'c1', name: 'Figma', glyph: 'figma', logoUrl: '' },
      { id: 'c2', name: 'GitHub', glyph: 'github', logoUrl: '' },
      { id: 'c3', name: 'Stripe', glyph: 'stripe', logoUrl: '' },
      { id: 'c4', name: 'Slack', glyph: 'slack', logoUrl: '' },
    ],
    showcaseCards: [
      {
        id: 'design-sys',
        title: 'Reusable client design systems',
        description: 'Ship consistent brand components, typography, and dark/light themes cleanly.',
        imageUrl: '',
        mockupVariant: 'design-system',
        promptTemplate:
          'Create a polished digital agency showcase and client deliverables portal with dark mode toggle and case studies',
      },
      {
        id: 'client-feedback',
        title: 'Client review & request tracker',
        description: 'Collect change requests and tie deliverables directly to milestone approvals.',
        imageUrl: '',
        mockupVariant: 'feedback-hub',
        promptTemplate:
          'Build a client feedback and milestone approval portal for an agency',
      },
    ],
    workflowBuildTitle: 'Build',
    workflowBuildDescription:
      'Turn client briefs into interactive prototypes during discovery calls, then refine down to exact files.',
    workflowBuildPromptPlaceholder: 'Describe your client project...',
    workflowBuildImageUrl: '',
    workflowRunTitle: 'Run',
    workflowRunDescription:
      'Publish live review links on custom domains or export clean Universal Web ZIP bundles anytime.',
    workflowGovernTitle: 'Govern',
    workflowGovernDescription:
      'Control white-label branding, collaborator edit roles, and version rollbacks across every client workspace.',
    connectorsHeading: 'Connect client tools, CMS feeds, and analytics.',
    connectorsCtaText: 'Explore connectors',
    connectorsImageUrl: '',
    securityHeading: 'Security built in, controls you set',
    securityItems: [
      {
        id: 'sec-wl',
        icon: 'shield',
        title: 'White-label ownership',
        description:
          'Ship on custom client domains with automated SSL and zero platform watermarks on Pro & Agency tiers.',
        imageUrl: '',
      },
      {
        id: 'sec-handoff',
        icon: 'key',
        title: 'Verified client handoff',
        description:
          'Invite clients by email with read-only or editor roles, or hand over clean TypeScript source via ZIP.',
        imageUrl: '',
      },
    ],
  },
  {
    slug: 'school-clinic',
    menuLabel: 'School & Clinic Portals',
    menuDescription: 'Student fees, attendance, clinic appointments, and digital receipts.',
    isActive: true,
    sortOrder: 4,
    heroBadge: 'Education & Healthcare',
    heroTitle: 'Modern portals for schools, colleges, and clinics',
    heroSubtitle:
      'Build secure parent, student, and patient portals with fee receipts, schedules, staff rosters, and mobile-friendly access in any language.',
    primaryCtaText: 'Get started',
    secondaryCtaText: 'Book a demo',
    heroImageUrl: '',
    trustedHeading: 'Designed for institutions across East Africa & globally',
    trustedCompanies: [
      { id: 'c1', name: 'Google Workspace', glyph: 'google', logoUrl: '' },
      { id: 'c2', name: 'Google Calendar', glyph: 'google_calendar', logoUrl: '' },
      { id: 'c3', name: 'Google Sheets', glyph: 'google_sheets', logoUrl: '' },
      { id: 'c4', name: 'AzamPay', glyph: 'azampay', logoUrl: '' },
    ],
    showcaseCards: [
      {
        id: 'portal-records',
        title: 'Student & patient portal records',
        description: 'Manage enrollments, fee balances, appointments, and verified receipts cleanly.',
        imageUrl: '',
        mockupVariant: 'portal-records',
        promptTemplate:
          'Build a school and clinic management portal with student/patient records, fee receipts, and appointment calendar',
      },
      {
        id: 'ops-attendance',
        title: 'Daily attendance & department health',
        description: 'Give administrators a single real-time summary across classes or wards.',
        imageUrl: '',
        mockupVariant: 'ops-metrics',
        promptTemplate:
          'Build an administration portal tracking daily attendance, fee collections, and department schedules',
      },
    ],
    workflowBuildTitle: 'Build',
    workflowBuildDescription:
      'Describe your registrar, bursar, or reception workflow and generate ready-to-run screens in seconds.',
    workflowBuildPromptPlaceholder: 'Describe your school or clinic portal...',
    workflowBuildImageUrl: '',
    workflowRunTitle: 'Run',
    workflowRunDescription:
      'Works smoothly on phones, tablets, and desktops with built-in multi-language support including Swahili.',
    workflowGovernTitle: 'Govern',
    workflowGovernDescription:
      'Protect student and patient privacy with strict role access for administrators, teachers, and clinicians.',
    connectorsHeading: 'Sync with Google Calendar, Drive, Sheets & Gmail.',
    connectorsCtaText: 'Explore connectors',
    connectorsImageUrl: '',
    securityHeading: 'Security built in, controls you set',
    securityItems: [
      {
        id: 'sec-privacy',
        icon: 'lock',
        title: 'Role-gated institutional data',
        description:
          'Ensure sensitive records remain accessible only to authorized staff and verified accounts.',
        imageUrl: '',
      },
      {
        id: 'sec-audit',
        icon: 'shield',
        title: 'Reliable cloud backups & SSL',
        description:
          'PostgreSQL storage and HTTPS encryption safeguard institutional records around the clock.',
        imageUrl: '',
      },
    ],
  },
];
