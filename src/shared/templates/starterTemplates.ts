import type { FileLanguage, GeneratedFile, TemplateDefinition } from '../types/models.ts';

function inferLanguage(path: string): FileLanguage {
  if (path.endsWith('.tsx')) return 'tsx';
  if (path.endsWith('.ts')) return 'typescript';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.html')) return 'html';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.md')) return 'markdown';
  return 'javascript';
}

function makeFiles(entries: Record<string, string>): Record<string, GeneratedFile> {
  const now = new Date().toISOString();
  const result: Record<string, GeneratedFile> = {};
  for (const [path, content] of Object.entries(entries)) {
    result[path] = {
      path,
      content: content.trimStart(),
      language: inferLanguage(path),
      updatedAt: now,
    };
  }
  return result;
}

export const STARTER_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'business-website',
    name: 'Business Website',
    category: 'Corporate & B2B',
    tagline: 'Enterprise consulting & digital transformation site',
    description:
      'Responsive B2B corporate site with regional office switcher, service capabilities, client outcomes, and an interactive consultation request form.',
    targetUseCase: 'Agencies, tech consultancies, and regional enterprises across Africa & global markets.',
    previewImage: '/src/assets/images/tpl_business_website_1795507187869.jpg',
    files: makeFiles({
      'src/index.css': `
body {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background-color: #ffffff;
  color: #0f172a;
}
`,
      'src/App.tsx': `
import React, { useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Globe2, Mail, MapPin, ShieldCheck } from 'lucide-react';

const OFFICES = [
  { city: 'Lagos', address: '14 Adeola Odeku St, Victoria Island', phone: '+234 1 555 0142', hours: 'WAT · 08:00–18:00' },
  { city: 'Nairobi', address: 'Delta Corner, Westlands', phone: '+254 20 555 0198', hours: 'EAT · 08:30–18:00' },
  { city: 'Johannesburg', address: '90 Rivonia Rd, Sandton', phone: '+27 11 555 0164', hours: 'SAST · 08:00–17:30' },
  { city: 'London', address: '22 Bishopsgate, EC2N 4BQ', phone: '+44 20 7946 0118', hours: 'GMT · 09:00–18:00' },
];

const SERVICES = [
  {
    title: 'Core Banking & Payment Modernization',
    summary: 'Cross-border settlement rails, mobile money orchestration, and ISO 20022 compliance migrations.',
    outcome: '99.98% settlement uptime across 6 corridors',
  },
  {
    title: 'Cloud Infrastructure & Data Platforms',
    summary: 'Multi-region Kubernetes architectures, warehouse governance, and low-latency edge caching.',
    outcome: '42% lower cloud spend in 90 days',
  },
  {
    title: 'Enterprise Product Engineering',
    summary: 'Dedicated TypeScript, React, and Go squads delivering mission-critical customer portals.',
    outcome: '14 enterprise launches delivered on schedule',
  },
];

export default function App() {
  const [selectedCity, setSelectedCity] = useState('Lagos');
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', company: '', email: '', scope: 'Cloud Infrastructure' });

  const activeOffice = OFFICES.find((o) => o.city === selectedCity) ?? OFFICES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 font-bold text-lg tracking-tight text-[#0A1628]">
            <Building2 className="w-5 h-5 text-orange-600" />
            <span>Meridian Advisory</span>
          </div>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#services" className="hover:text-slate-900 transition-colors">Services</a>
            <a href="#offices" className="hover:text-slate-900 transition-colors">Offices</a>
            <a href="#contact" className="hover:text-slate-900 transition-colors">Contact</a>
          </nav>
          <a
            href="#contact"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0A1628] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Book Briefing
          </a>
        </div>
      </header>

      <section className="bg-[#0A1628] text-white py-20 px-6">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-400">
              Africa &amp; Global Technology Advisory
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12]">
              Resilient digital infrastructure for high-growth enterprises.
            </h1>
            <p className="text-slate-300 text-lg max-w-2xl leading-relaxed">
              We partner with financial institutions, logistics operators, and telecom leaders to modernize core platforms from Lagos and Nairobi to London.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#contact"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-sm font-semibold text-white transition-colors"
              >
                Schedule Consultation
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#services"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-700 hover:border-slate-500 text-sm font-medium text-slate-200 transition-colors"
              >
                Explore Capabilities
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-3xl font-bold tabular-nums">120+</div>
              <div className="text-xs text-slate-400 mt-1">Enterprise deployments</div>
            </div>
            <div className="p-5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-3xl font-bold tabular-nums text-orange-400">4</div>
              <div className="text-xs text-slate-400 mt-1">Regional hubs</div>
            </div>
            <div className="p-5 rounded-xl bg-white/5 border border-white/10 col-span-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-orange-400" />
                ISO 27001 &amp; PCI-DSS Delivery Standards
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Audited architecture reviews and automated compliance pipelines built into every release.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="max-w-6xl mx-auto px-6 py-20">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Core Capabilities</h2>
          <p className="text-slate-600 mt-3">
            Practical engineering leadership from architecture blueprint through production rollout.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {SERVICES.map((service, idx) => (
            <div key={service.title} className="p-6 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-orange-600 mb-3">0{idx + 1}. Practice Area</div>
                <h3 className="text-lg font-bold text-slate-900">{service.title}</h3>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">{service.summary}</p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-medium text-slate-800">
                {service.outcome}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="offices" className="bg-slate-50 border-y border-slate-200 py-16 px-6">
        <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5">
            <h2 className="text-2xl font-bold text-slate-900">Regional Presence</h2>
            <p className="text-sm text-slate-600 mt-2">
              Select a hub to view local engineering and advisory leadership contacts.
            </p>
            <div className="flex flex-wrap gap-2 mt-5">
              {OFFICES.map((office) => (
                <button
                  key={office.city}
                  onClick={() => setSelectedCity(office.city)}
                  className={\`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors \${
                    selectedCity === office.city
                      ? 'bg-[#0A1628] text-white border-[#0A1628]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }\`}
                >
                  {office.city}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Globe2 className="w-4 h-4 text-orange-600" />
              {activeOffice.city} Regional Hub
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <MapPin className="w-4 h-4 text-slate-400" />
              {activeOffice.address}
            </div>
            <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 flex flex-wrap gap-4">
              <span>{activeOffice.phone}</span>
              <span>·</span>
              <span>{activeOffice.hours}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="contact" className="max-w-3xl mx-auto px-6 py-20">
        <div className="border border-slate-200 rounded-2xl p-8 bg-white">
          <h2 className="text-2xl font-bold text-slate-900">Request an Architecture Briefing</h2>
          <p className="text-sm text-slate-600 mt-1">
            Share your timeline and system goals. Our regional principals respond within one business day.
          </p>

          {submitted ? (
            <div className="mt-6 p-5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-emerald-900">Briefing request recorded</div>
                <p className="text-xs text-emerald-800 mt-1">
                  Thank you, {form.name}. Our {selectedCity} team will reach out to {form.email} regarding {form.scope}.
                </p>
                <button
                  onClick={() => setSubmitted(false)}
                  className="mt-3 text-xs font-semibold text-emerald-900 underline"
                >
                  Submit another inquiry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Chidi Okonkwo"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Company</label>
                  <input
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="Kora Logistics Ltd"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="chidi@company.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Primary Focus</label>
                  <select
                    value={form.scope}
                    onChange={(e) => setForm({ ...form, scope: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    <option>Cloud Infrastructure</option>
                    <option>Payment Modernization</option>
                    <option>Enterprise Web Portal</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors"
              >
                <Mail className="w-4 h-4" />
                Send Request
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
`,
    }),
  },
  {
    id: 'ecommerce-website',
    name: 'E-commerce Website',
    category: 'Retail & Storefront',
    tagline: 'Modern storefront with search, filters & live cart',
    description:
      'Clean contemporary storefront featuring category filtering, product search, currency display, and an interactive slide-over shopping cart.',
    targetUseCase: 'Direct-to-consumer brands, artisan marketplaces, and retail merchants.',
    previewImage: '/src/assets/images/tpl_ecommerce_store_1795507188262.jpg',
    files: makeFiles({
      'src/index.css': `
body {
  background-color: #fafaf9;
  color: #1c1917;
}
`,
      'src/data/products.ts': `
export interface Product {
  id: string;
  name: string;
  category: 'Apparel' | 'Home' | 'Accessories';
  priceUsd: number;
  origin: string;
  description: string;
  accent: string;
}

export const PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'Adire Indigo Overshirt',
    category: 'Apparel',
    priceUsd: 95,
    origin: 'Abeokuta, Nigeria',
    description: 'Hand-dyed heavyweight cotton overshirt tailored for breathable warm-weather layering.',
    accent: 'from-slate-800 to-blue-900',
  },
  {
    id: 'prod-2',
    name: 'Woven Raffia Weekender',
    category: 'Accessories',
    priceUsd: 140,
    origin: 'Accra, Ghana',
    description: 'Structured travel tote with vegetable-tanned leather handles and brass hardware.',
    accent: 'from-amber-800 to-orange-900',
  },
  {
    id: 'prod-3',
    name: 'Kisii Soapstone Carafe Set',
    category: 'Home',
    priceUsd: 68,
    origin: 'Kisii, Kenya',
    description: 'Hand-turned natural stone pitcher and two tumblers finished with food-safe mineral oil.',
    accent: 'from-stone-700 to-neutral-900',
  },
  {
    id: 'prod-4',
    name: 'Kente Trim Linen Jacket',
    category: 'Apparel',
    priceUsd: 165,
    origin: 'Kumasi, Ghana',
    description: 'Relaxed unlined blazer crafted from Belgian linen with subtle woven lapel piping.',
    accent: 'from-orange-700 to-slate-900',
  },
  {
    id: 'prod-5',
    name: 'Hand-Hammered Brass Cuff',
    category: 'Accessories',
    priceUsd: 48,
    origin: 'Nairobi, Kenya',
    description: 'Recycled solid brass cuff forged by Nairobi metalwork artisans.',
    accent: 'from-amber-700 to-stone-800',
  },
  {
    id: 'prod-6',
    name: 'Bogolan Throw Blanket',
    category: 'Home',
    priceUsd: 112,
    origin: 'Segou, Mali',
    description: 'Traditional fermented mud-cloth geometric throw woven on narrow strip looms.',
    accent: 'from-neutral-800 to-amber-950',
  },
];
`,
      'src/App.tsx': `
import React, { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, Trash2, X } from 'lucide-react';
import { PRODUCTS, Product } from './data/products';

interface CartItem {
  product: Product;
  quantity: number;
}

export default function App() {
  const [category, setCategory] = useState<'All' | Product['category']>('All');
  const [query, setQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([{ product: PRODUCTS[0], quantity: 1 }]);
  const [orderPlaced, setOrderPlaced] = useState(false);

  const filteredProducts = useMemo(() => {
    return PRODUCTS.filter((p) => {
      const matchesCat = category === 'All' || p.category === category;
      const matchesQuery =
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.origin.toLowerCase().includes(query.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [category, query]);

  const addToCart = (product: Product) => {
    setOrderPlaced(false);
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === id ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.priceUsd * item.quantity, 0);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="font-bold text-lg tracking-tight text-stone-900">KOLA &amp; LOOM</div>
          <div className="hidden sm:flex items-center gap-2 flex-1 max-w-sm">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search crafts or origin..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-stone-100 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>
          <button
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A1628] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart ({totalCount})</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-600">
              Contemporary Craft Storefront
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900 mt-1">
              Artisan Goods, Shipped Worldwide
            </h1>
          </div>
          <div className="flex items-center gap-1.5 bg-stone-200/70 p-1 rounded-lg">
            {(['All', 'Apparel', 'Home', 'Accessories'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={\`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors \${
                  category === cat ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }\`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => (
            <div key={product.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
              <div className={\`h-44 bg-gradient-to-br \${product.accent} p-5 flex items-end justify-between text-white\`}>
                <span className="text-xs font-medium text-white/80">{product.origin}</span>
                <span className="text-lg font-bold tabular-nums">\${product.priceUsd}</span>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs text-stone-500">{product.category}</div>
                  <h3 className="text-base font-bold text-stone-900 mt-1">{product.name}</h3>
                  <p className="text-sm text-stone-600 mt-2 leading-relaxed">{product.description}</p>
                </div>
                <button
                  onClick={() => addToCart(product)}
                  className="mt-5 w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
                >
                  Add to Bag
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>

      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h2 className="text-lg font-bold">Shopping Bag</h2>
              <button onClick={() => setCartOpen(false)} className="p-1.5 text-stone-500 hover:text-stone-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {orderPlaced ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  Order simulated in preview! Connect a payment gateway like Paystack or Stripe to go live.
                </div>
              ) : cart.length === 0 ? (
                <p className="text-sm text-stone-500 text-center py-12">Your shopping bag is empty.</p>
              ) : (
                cart.map(({ product, quantity }) => (
                  <div key={product.id} className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
                    <div>
                      <div className="text-sm font-semibold text-stone-900">{product.name}</div>
                      <div className="text-xs text-stone-500 tabular-nums">\${product.priceUsd} each</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateQty(product.id, -1)}
                        className="p-1 rounded border border-stone-200 hover:bg-stone-100"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-semibold w-5 text-center tabular-nums">{quantity}</span>
                      <button
                        onClick={() => updateQty(product.id, 1)}
                        className="p-1 rounded border border-stone-200 hover:bg-stone-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => updateQty(product.id, -quantity)}
                        className="p-1 text-stone-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-stone-200 pt-4 space-y-3">
              <div className="flex items-center justify-between text-sm font-bold">
                <span>Subtotal</span>
                <span className="tabular-nums">\${subtotal}</span>
              </div>
              <button
                disabled={cart.length === 0}
                onClick={() => {
                  setOrderPlaced(true);
                  setCart([]);
                }}
                className="w-full py-3 rounded-lg bg-[#0A1628] text-white text-sm font-semibold disabled:opacity-40"
              >
                Checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
`,
    }),
  },
  {
    id: 'school-management',
    name: 'School Management System',
    category: 'Education & Admin',
    tagline: 'Student records, attendance & tuition tracking',
    description:
      'Academic administration portal with student search, fee status filtering, quick attendance toggles, and new student enrollment.',
    targetUseCase: 'Primary/secondary schools, academies, and training institutes.',
    previewImage: '/src/assets/images/tpl_school_portal_1795507189502.jpg',
    files: makeFiles({
      'src/index.css': `
body {
  background-color: #f8fafc;
  color: #0f172a;
}
`,
      'src/App.tsx': `
import React, { useMemo, useState } from 'react';
import { GraduationCap, Plus, Search, Users } from 'lucide-react';

interface Student {
  id: string;
  name: string;
  grade: string;
  guardian: string;
  feeStatus: 'Paid' | 'Pending' | 'Partial';
  presentToday: boolean;
}

const INITIAL_STUDENTS: Student[] = [
  { id: 'AMN-101', name: 'Zainab Bello', grade: 'Grade 10', guardian: 'Ibrahim Bello', feeStatus: 'Paid', presentToday: true },
  { id: 'AMN-102', name: 'Kwame Mensah', grade: 'Grade 11', guardian: 'Abena Mensah', feeStatus: 'Pending', presentToday: true },
  { id: 'AMN-103', name: 'Wanjiku Kamau', grade: 'Grade 10', guardian: 'Peter Kamau', feeStatus: 'Paid', presentToday: false },
  { id: 'AMN-104', name: 'Thabo Mokoena', grade: 'Grade 12', guardian: 'Naledi Mokoena', feeStatus: 'Partial', presentToday: true },
  { id: 'AMN-105', name: 'Amina Diallo', grade: 'Grade 9', guardian: 'Moussa Diallo', feeStatus: 'Paid', presentToday: true },
];

export default function App() {
  const [students, setStudents] = useState<Student[]>(INITIAL_STUDENTS);
  const [search, setSearch] = useState('');
  const [feeFilter, setFeeFilter] = useState<'All' | Student['feeStatus']>('All');
  const [newName, setNewName] = useState('');
  const [newGrade, setNewGrade] = useState('Grade 10');
  const [newGuardian, setNewGuardian] = useState('');

  const visibleStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesFee = feeFilter === 'All' || s.feeStatus === feeFilter;
      const matchesSearch =
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.id.toLowerCase().includes(search.toLowerCase());
      return matchesFee && matchesSearch;
    });
  }, [students, search, feeFilter]);

  const toggleAttendance = (id: string) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, presentToday: !s.presentToday } : s))
    );
  };

  const handleEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newGuardian.trim()) return;
    const nextNum = 101 + students.length;
    setStudents((prev) => [
      {
        id: \`AMN-\${nextNum}\`,
        name: newName.trim(),
        grade: newGrade,
        guardian: newGuardian.trim(),
        feeStatus: 'Pending',
        presentToday: true,
      },
      ...prev,
    ]);
    setNewName('');
    setNewGuardian('');
  };

  const presentCount = students.filter((s) => s.presentToday).length;
  const paidCount = students.filter((s) => s.feeStatus === 'Paid').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-[#0A1628] text-white px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-lg">
            <GraduationCap className="w-5 h-5 text-orange-400" />
            <span>Amani Academy Portal</span>
          </div>
          <span className="text-xs text-slate-300">Term 2 · 2026 Academic Year</span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Enrolled Students</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{students.length}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Present Today</div>
            <div className="text-2xl font-bold mt-1 text-emerald-700 tabular-nums">
              {presentCount} / {students.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Tuition Cleared</div>
            <div className="text-2xl font-bold mt-1 text-orange-600 tabular-nums">
              {paidCount} / {students.length}
            </div>
          </div>
        </div>

        <form onSubmit={handleEnroll} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-3">
            <Users className="w-4 h-4 text-orange-600" />
            Quick Student Enrollment
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Student full name"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              value={newGuardian}
              onChange={(e) => setNewGuardian(e.target.value)}
              placeholder="Guardian name"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={newGrade}
              onChange={(e) => setNewGrade(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option>Grade 9</option>
              <option>Grade 10</option>
              <option>Grade 11</option>
              <option>Grade 12</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Enroll Student
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or ID..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['All', 'Paid', 'Partial', 'Pending'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setFeeFilter(status)}
                  className={\`px-3 py-1 text-xs font-semibold rounded-md \${
                    feeFilter === status ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }\`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Student ID</th>
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-4 font-semibold">Class</th>
                  <th className="py-3 px-4 font-semibold">Guardian</th>
                  <th className="py-3 px-4 font-semibold">Fee Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{student.id}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{student.name}</td>
                    <td className="py-3 px-4 text-slate-600">{student.grade}</td>
                    <td className="py-3 px-4 text-slate-600">{student.guardian}</td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          student.feeStatus === 'Paid'
                            ? 'text-emerald-700'
                            : student.feeStatus === 'Partial'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {student.feeStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleAttendance(student.id)}
                        className={\`px-3 py-1 rounded-md text-xs font-semibold border transition-colors \${
                          student.presentToday
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }\`}
                      >
                        {student.presentToday ? 'Present' : 'Absent'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
`,
    }),
  },
  {
    id: 'portfolio-website',
    name: 'Portfolio Website',
    category: 'Creative & Personal',
    tagline: 'Minimalist designer & engineer portfolio',
    description:
      'Editorial portfolio with selected case studies, interactive project detail drawer, capabilities list, and direct inquiry form.',
    targetUseCase: 'Product designers, software engineers, studios, and independent consultants.',
    previewImage: '/src/assets/images/tpl_portfolio_site_1795507188548.jpg',
    files: makeFiles({
      'src/index.css': `
body {
  background-color: #ffffff;
  color: #0f172a;
}
`,
      'src/App.tsx': `
import React, { useState } from 'react';
import { ArrowUpRight, Mail, X } from 'lucide-react';

interface CaseStudy {
  id: string;
  year: string;
  client: string;
  title: string;
  role: string;
  summary: string;
  impact: string;
}

const WORKS: CaseStudy[] = [
  {
    id: 'work-1',
    year: '2026',
    client: 'KoboFlow Logistics',
    title: 'Cross-Border Fleet Dispatch Console',
    role: 'Lead Product Designer',
    summary: 'Redesigned customs manifest workflows and live corridor tracking for 1,800 commercial trucks across West Africa.',
    impact: 'Reduced dispatch clearance time by 34%.',
  },
  {
    id: 'work-2',
    year: '2025',
    client: 'SanaHealth Clinics',
    title: 'Offline-First Patient Triage App',
    role: 'Design Systems & UX',
    summary: 'Built a touch-friendly clinical intake interface operating reliably on low-bandwidth tablets in rural clinics.',
    impact: 'Adopted across 62 community clinics.',
  },
  {
    id: 'work-3',
    year: '2025',
    client: 'ZuriPay Treasury',
    title: 'Multi-Currency FX Settlement Portal',
    role: 'Product Architecture',
    summary: 'Unified NGN, KES, GHS, and USD liquidity management into a single verifiable ledger.',
    impact: '$18M monthly volume onboarded in quarter one.',
  },
];

export default function App() {
  const [selected, setSelected] = useState<CaseStudy | null>(null);
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="max-w-5xl mx-auto px-6 py-7 flex items-center justify-between border-b border-slate-100">
        <span className="font-bold tracking-tight text-base">Tunde Adebayo</span>
        <nav className="flex items-center gap-6 text-sm text-slate-600">
          <a href="#work" className="hover:text-slate-900">Work</a>
          <a href="#about" className="hover:text-slate-900">About</a>
          <a href="#contact" className="text-orange-600 font-semibold hover:text-orange-500">Contact</a>
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-16 space-y-20">
        <section className="max-w-3xl space-y-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-600">
            Product Designer &amp; Design Engineer · Lagos / Remote
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-[#0A1628]">
            Designing clear, dependable software for emerging and global markets.
          </h1>
          <p className="text-lg text-slate-600 leading-relaxed">
            Over the past 7 years I have partnered with fintech, health, and logistics teams to ship accessible interfaces built for real-world constraints.
          </p>
        </section>

        <section id="work" className="space-y-6">
          <h2 className="text-xl font-bold text-slate-900">Selected Case Studies</h2>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {WORKS.map((work) => (
              <div
                key={work.id}
                onClick={() => setSelected(work)}
                className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group hover:bg-slate-50/80 px-3 -mx-3 rounded-lg transition-colors"
              >
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">
                    {work.year} · {work.client} · {work.role}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-orange-600 transition-colors">
                    {work.title}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 group-hover:text-orange-600">
                  Read Case Study
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
            ))}
          </div>
        </section>

        <section id="about" className="grid md:grid-cols-2 gap-10">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Approach</h2>
            <p className="text-sm text-slate-600 mt-3 leading-relaxed">
              Every project starts with field observation, crisp information hierarchy, and production-ready TypeScript components rather than static slide decks.
            </p>
          </div>
          <div id="contact" className="border border-slate-200 rounded-xl p-6 bg-slate-50">
            <h3 className="text-base font-bold text-slate-900">Start a Conversation</h3>
            {sent ? (
              <p className="text-sm text-emerald-700 mt-3 font-medium">
                Thanks for reaching out — your note was logged in this preview.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSent(true);
                }}
                className="mt-4 space-y-3"
              >
                <input
                  required
                  type="email"
                  placeholder="Your email address"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Tell me about your product..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A1628] text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Send Note
                </button>
              </form>
            )}
          </div>
        </section>
      </main>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs text-slate-500">{selected.client} · {selected.year}</div>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{selected.title}</h3>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{selected.summary}</p>
            <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-900">
              Outcome: {selected.impact}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
`,
    }),
  },
  {
    id: 'saas-dashboard',
    name: 'SaaS Dashboard',
    category: 'Analytics & Fintech',
    tagline: 'Multi-currency payment analytics & ledger',
    description:
      'Operational SaaS dashboard with currency switcher (USD, NGN, KES), tabular KPI metrics, status filtering, and live transaction search.',
    targetUseCase: 'Fintech platforms, B2B SaaS analytics, and operations teams.',
    previewImage: '/src/assets/images/tpl_saas_dashboard_1795507189815.jpg',
    files: makeFiles({
      'src/index.css': `
body {
  background-color: #f8fafc;
  color: #0f172a;
}
.tabular-nums {
  font-variant-numeric: tabular-nums;
}
`,
      'src/App.tsx': `
import React, { useMemo, useState } from 'react';
import { Activity, ArrowUpRight, Search } from 'lucide-react';

type Currency = 'USD' | 'NGN' | 'KES';

const RATES: Record<Currency, { symbol: string; mult: number }> = {
  USD: { symbol: '$', mult: 1 },
  NGN: { symbol: '₦', mult: 1580 },
  KES: { symbol: 'KSh ', mult: 129 },
};

const TRANSACTIONS = [
  { id: 'TX-9041', merchant: 'Kora Freight Ltd', corridor: 'Lagos → Accra', amountUsd: 4250, status: 'Settled', time: '14:22 UTC' },
  { id: 'TX-9040', merchant: 'Nairobi Roast Co.', corridor: 'Nairobi → London', amountUsd: 1890, status: 'Settled', time: '13:58 UTC' },
  { id: 'TX-9039', merchant: 'Amani Cloud Edu', corridor: 'Kigali → Nairobi', amountUsd: 940, status: 'Processing', time: '13:14 UTC' },
  { id: 'TX-9038', merchant: 'Savanna Solar Grid', corridor: 'Cape Town → Lusaka', amountUsd: 7120, status: 'Settled', time: '12:40 UTC' },
  { id: 'TX-9037', merchant: 'Dakar Retail Group', corridor: 'Dakar → Abidjan', amountUsd: 615, status: 'Flagged', time: '11:51 UTC' },
];

export default function App() {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Settled' | 'Processing' | 'Flagged'>('All');
  const [search, setSearch] = useState('');

  const rate = RATES[currency];
  const formatMoney = (usd: number) => {
    const val = Math.round(usd * rate.mult).toLocaleString();
    return \`\${rate.symbol}\${val}\`;
  };

  const rows = useMemo(() => {
    return TRANSACTIONS.filter((tx) => {
      const okStatus = statusFilter === 'All' || tx.status === statusFilter;
      const okSearch =
        tx.merchant.toLowerCase().includes(search.toLowerCase()) ||
        tx.id.toLowerCase().includes(search.toLowerCase());
      return okStatus && okSearch;
    });
  }, [statusFilter, search]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-bold text-base text-[#0A1628]">
            <Activity className="w-5 h-5 text-orange-600" />
            <span>PayBridge Treasury</span>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(['USD', 'NGN', 'KES'] as const).map((cur) => (
              <button
                key={cur}
                onClick={() => setCurrency(cur)}
                className={\`px-3 py-1 text-xs font-semibold rounded-md transition-colors \${
                  currency === cur ? 'bg-[#0A1628] text-white' : 'text-slate-600 hover:text-slate-900'
                }\`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">30-Day Settlement Volume</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{formatMoney(284500)}</div>
            <div className="text-xs text-emerald-700 mt-2 inline-flex items-center gap-1 font-medium">
              <ArrowUpRight className="w-3.5 h-3.5" /> +18.4% vs prior period
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Active Corridors</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">12</div>
            <div className="text-xs text-slate-500 mt-2">Pan-African &amp; UK rails</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Average Payout Speed</div>
            <div className="text-2xl font-bold mt-1 tabular-nums text-orange-600">4.2 min</div>
            <div className="text-xs text-slate-500 mt-2">Instant mobile money enabled</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant or ID..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['All', 'Settled', 'Processing', 'Flagged'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={\`px-3 py-1 text-xs font-semibold rounded-md \${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }\`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reference</th>
                  <th className="py-3 px-4 font-semibold">Merchant</th>
                  <th className="py-3 px-4 font-semibold">Corridor</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount ({currency})</th>
                  <th className="py-3 px-4 font-semibold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{tx.id}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{tx.merchant}</td>
                    <td className="py-3 px-4 text-slate-600">{tx.corridor}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          tx.status === 'Settled'
                            ? 'text-emerald-700'
                            : tx.status === 'Processing'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(tx.amountUsd)}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums">{tx.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
`,
    }),
  },
];
