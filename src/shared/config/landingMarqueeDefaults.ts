import type { LandingMarqueeConfigDTO } from '../types/models.ts';

export const DEFAULT_LANDING_MARQUEE: LandingMarqueeConfigDTO = {
  heading: 'Trusted across leading stacks & payment networks worldwide',
  brands: [
    { id: 'google', name: 'Google', glyph: 'google', logoUrl: '', isActive: true, sortOrder: 0 },
    { id: 'airbnb', name: 'airbnb', glyph: 'airbnb', logoUrl: '', isActive: true, sortOrder: 1 },
    { id: 'coinbase', name: 'coinbase', glyph: 'coinbase', logoUrl: '', isActive: true, sortOrder: 2 },
    { id: 'notion', name: 'Notion', glyph: 'notion', logoUrl: '', isActive: true, sortOrder: 3 },
    { id: 'paypal', name: 'PayPal', glyph: 'paypal', logoUrl: '', isActive: true, sortOrder: 4 },
    { id: 'shopify', name: 'shopify', glyph: 'shopify', logoUrl: '', isActive: true, sortOrder: 5 },
    { id: 'stripe', name: 'stripe', glyph: 'stripe', logoUrl: '', isActive: true, sortOrder: 6 },
    { id: 'zoom', name: 'zoom', glyph: 'zoom', logoUrl: '', isActive: true, sortOrder: 7 },
    { id: 'github', name: 'GitHub', glyph: 'github', logoUrl: '', isActive: true, sortOrder: 8 },
    { id: 'slack', name: 'Slack', glyph: 'slack', logoUrl: '', isActive: true, sortOrder: 9 },
    { id: 'figma', name: 'Figma', glyph: 'figma', logoUrl: '', isActive: true, sortOrder: 10 },
    { id: 'supabase', name: 'Supabase', glyph: 'supabase', logoUrl: '', isActive: true, sortOrder: 11 },
    { id: 'mpesa', name: 'M-Pesa', glyph: 'azampay', logoUrl: '', isActive: true, sortOrder: 12 },
  ],
};
