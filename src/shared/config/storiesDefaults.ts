import type { CustomerStoryDTO } from '../types/models.ts';

export const DEFAULT_CUSTOMER_STORIES: CustomerStoryDTO[] = [
  {
    id: 'paybridge',
    company: 'PayBridge Regional Studio',
    headline:
      'How product teams ship client demos and payment portals 4x faster with Selvix AI Studio',
    summary:
      'Instead of wiring boilerplate layouts and payment forms from scratch before every client pitch, the team describes the workflow in Selvix AI Studio, iterates live with Click-to-Edit, and exports or publishes straight from the dashboard.',
    beforeText:
      'Every client pitch required 2–3 weeks of manual frontend setup, custom M-Pesa/Stripe form wiring, and separate hosting scripts.',
    outcomeText:
      'Launches branded, mobile-ready client prototypes and billing portals in under 6 minutes with universal ZIP and domain export.',
    imageUrl: '/src/assets/images/story_paybridge_studio_1796486084825.jpg',
    metrics: [
      { value: '50%+', label: 'less time from brief to demo' },
      { value: '3–4', label: 'interactive apps built per week' },
      { value: '6 min', label: 'average first working build' },
    ],
    isFeatured: true,
    isActive: true,
    sortOrder: 0,
  },
  {
    id: 'kilimanjaro',
    company: 'Kilimanjaro Commerce',
    headline: 'Unified multi-branch inventory & mobile money storefront',
    summary:
      'Replaced three disconnected SaaS subscriptions with a unified inventory and mobile money portal built in Selvix AI Studio.',
    beforeText: 'Manual WhatsApp orders and spreadsheet stock tracking across 4 branches.',
    outcomeText:
      'Launched a custom React storefront + admin ledger in under 48 hours, saving $640/month.',
    imageUrl: '/src/assets/images/story_kilimanjaro_commerce_1796486084641.jpg',
    metrics: [
      { value: '$640/mo', label: 'SaaS spend saved' },
      { value: '48 hrs', label: 'brief to live launch' },
    ],
    isFeatured: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'swahilipay',
    company: 'Dar & Nairobi Ops Collective',
    headline: 'Client onboarding portals & live regional SME previews',
    summary:
      'Built internal client onboarding portals and live deployment previews for 14 regional SMEs.',
    beforeText: 'Waiting 3 weeks per client for custom landing pages and payment forms.',
    outcomeText:
      'Ships 3–4 tailored client prototypes every week with clean ZIP & custom domain handoff.',
    imageUrl: '/src/assets/images/story_dar_nairobi_ops_1796486084716.jpg',
    metrics: [
      { value: '14 SMEs', label: 'onboarded portals' },
      { value: '4x', label: 'faster client delivery' },
    ],
    isFeatured: false,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'nuru',
    company: 'Nuru Health Clinics',
    headline: 'Digital clinic intake, scheduling & billing workspace',
    summary:
      'Digitized patient check-in, doctor schedules, and billing summaries without hiring an external agency.',
    beforeText: 'Paper intake registers and delayed end-of-day reconciliation.',
    outcomeText: 'Cut patient check-in time by 58% across 2 outpatient clinics.',
    imageUrl: '/src/assets/images/story_nuru_clinics_1796486084810.jpg',
    metrics: [
      { value: '58%', label: 'faster patient check-in' },
      { value: '2', label: 'clinics live in week 1' },
    ],
    isFeatured: false,
    isActive: true,
    sortOrder: 3,
  },
];
