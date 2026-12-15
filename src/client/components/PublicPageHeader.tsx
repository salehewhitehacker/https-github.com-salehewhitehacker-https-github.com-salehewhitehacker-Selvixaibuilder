import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronRight, Menu, X } from 'lucide-react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type { ResourceSlug, SolutionPageDTO } from '../../shared/types/models.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type ActivePublicSection =
  | 'home'
  | 'solutions'
  | 'capabilities'
  | 'resources'
  | 'community'
  | 'pricing'
  | 'security'
  | 'founder-guide';

export const RESOURCE_MENU_ITEMS: Array<{
  slug: ResourceSlug;
  title: string;
  description: string;
}> = [
  {
    slug: 'hosting',
    title: 'Native Hosting & Custom Domains',
    description: 'Wildcard *.selvix previews, custom DNS & Auto SSL',
  },
  {
    slug: 'architecture',
    title: 'Multi-Agent Builder Architecture',
    description: 'Architect, Coder, Verifier & 0-credit Auto-Fix loop',
  },
  {
    slug: 'payments',
    title: 'Local & Global Payment Rails',
    description: 'M-Pesa, Mixx by Yas, Airtel Money, Stripe & PayPal',
  },
  {
    slug: 'connectors',
    title: 'Workspace Connectors & APIs',
    description: 'OAuth, Google Workspace, GitHub, PostgreSQL & webhooks',
  },
];

interface PublicPageHeaderProps {
  activeSection: ActivePublicSection;
  activeResourceSlug?: ResourceSlug;
  solutionsPages?: SolutionPageDTO[];
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenSolution: (slug: string) => void;
  onOpenCapabilities: () => void;
  onOpenCommunity: () => void;
  onOpenResource: (slug: ResourceSlug) => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide?: () => void;
}

export const PublicPageHeader: React.FC<PublicPageHeaderProps> = ({
  activeSection,
  activeResourceSlug,
  solutionsPages,
  isAuthenticated,
  onBackHome,
  onOpenAuth,
  onOpenSolution,
  onOpenCapabilities,
  onOpenCommunity,
  onOpenResource,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
}) => {
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerGroup, setDrawerGroup] = useState<'solutions' | 'resources' | null>(null);

  const activeSolutions = useMemo(() => {
    const active = (solutionsPages ?? []).filter((p) => p.isActive);
    return active.length > 0 ? active : DEFAULT_SOLUTIONS_PAGES;
  }, [solutionsPages]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-slate-200/80 bg-[#FAF9F6]/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={28} className="shrink-0" />
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
              Selvix AI Builder
            </span>
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-slate-600">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setResourcesOpen(false);
                  setSolutionsOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'solutions'
                    ? 'text-slate-950 font-semibold'
                    : 'hover:text-slate-950'
                }`}
                aria-expanded={solutionsOpen}
              >
                <span>Solutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    solutionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {solutionsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSolutionsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
                    {activeSolutions.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setSolutionsOpen(false);
                          onOpenSolution(item.slug);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-slate-900 flex items-center justify-between gap-2">
                          <span>{item.menuLabel}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        {item.menuDescription && (
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {item.menuDescription}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCapabilities}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'capabilities'
                  ? 'text-slate-950 font-semibold'
                  : 'hover:text-slate-950'
              }`}
            >
              Capabilities
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSolutionsOpen(false);
                  setResourcesOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'resources'
                    ? 'text-slate-950 font-semibold'
                    : 'hover:text-slate-950'
                }`}
                aria-expanded={resourcesOpen}
              >
                <span>Resources</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    resourcesOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {resourcesOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setResourcesOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-10 z-40 w-80 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
                    {RESOURCE_MENU_ITEMS.map((item) => {
                      const isCurrent =
                        activeSection === 'resources' && activeResourceSlug === item.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => {
                            setResourcesOpen(false);
                            onOpenResource(item.slug);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                            isCurrent ? 'bg-[#0B57D0]/8 text-[#0B57D0]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between gap-2">
                            <span>{item.title}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {item.description}
                          </p>
                        </button>
                      );
                    })}
                    {onOpenFounderGuide && (
                      <button
                        type="button"
                        onClick={() => {
                          setResourcesOpen(false);
                          onOpenFounderGuide();
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer border-t border-slate-100 mt-1"
                      >
                        <div className="text-xs font-semibold text-slate-900 flex items-center justify-between gap-2">
                          <span>Founder Security Guide</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                          6-chapter production readiness &amp; due diligence manual
                        </p>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCommunity}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'community'
                  ? 'text-slate-950 font-semibold'
                  : 'hover:text-slate-950'
              }`}
            >
              Community
            </button>

            <button
              type="button"
              onClick={onOpenPricing}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'pricing'
                  ? 'text-slate-950 font-semibold'
                  : 'hover:text-slate-950'
              }`}
            >
              Pricing
            </button>

            <button
              type="button"
              onClick={onOpenSecurity}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'security'
                  ? 'text-slate-950 font-semibold'
                  : 'hover:text-slate-950'
              }`}
            >
              Security
            </button>
          </nav>

          {/* Zone 3: Primary CTA + Menu Drawer Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="navbar" />

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Log in
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="h-9 px-4 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs sm:text-[13px] font-semibold tracking-tight shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open workspace' : 'Get started'}
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerGroup(null);
                setDrawerOpen(true);
              }}
              className="w-9 h-9 rounded-full border border-slate-300/90 bg-white text-slate-800 flex items-center justify-center hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Light Editorial Drawer Menu */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 bg-[#FAF9F6] text-slate-900 flex flex-col justify-between"
            role="dialog"
            aria-modal="true"
            aria-label="Selvix navigation menu"
          >
            <div className="h-16 px-4 sm:px-8 border-b border-slate-200/80 shrink-0">
              <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onBackHome();
                  }}
                  className="flex items-center gap-2.5 cursor-pointer"
                >
                  <BrandLogo size={28} />
                  <span className="font-display text-base font-bold text-slate-950">
                    Selvix AI Builder
                  </span>
                </button>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenAuth('signup');
                    }}
                    className="h-9 px-4 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {isAuthenticated ? 'Open workspace' : 'Get started'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="w-9 h-9 rounded-full border border-slate-300 bg-white text-slate-800 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 max-w-3xl w-full mx-auto divide-y divide-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onBackHome();
                }}
                className="w-full flex items-center justify-between py-4 text-lg font-semibold text-slate-900 cursor-pointer"
              >
                <span>Home</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {/* Solutions Group */}
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setDrawerGroup((prev) => (prev === 'solutions' ? null : 'solutions'))
                  }
                  className="w-full flex items-center justify-between py-1 text-lg font-semibold text-slate-900 cursor-pointer"
                >
                  <span>Solutions</span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-500 transition-transform ${
                      drawerGroup === 'solutions' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {drawerGroup === 'solutions' && (
                  <div className="mt-2.5 pl-3 space-y-2 border-l border-slate-200">
                    {activeSolutions.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onOpenSolution(item.slug);
                        }}
                        className="block w-full text-left py-1.5 text-sm text-slate-600 hover:text-[#0B57D0] cursor-pointer"
                      >
                        {item.menuLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenCapabilities();
                }}
                className={`w-full flex items-center justify-between py-4 text-lg font-semibold cursor-pointer ${
                  activeSection === 'capabilities' ? 'text-[#0B57D0]' : 'text-slate-900'
                }`}
              >
                <span>Capabilities</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {/* Resources Group */}
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setDrawerGroup((prev) => (prev === 'resources' ? null : 'resources'))
                  }
                  className="w-full flex items-center justify-between py-1 text-lg font-semibold text-slate-900 cursor-pointer"
                >
                  <span>Resources</span>
                  <ChevronRight
                    className={`w-4 h-4 text-slate-500 transition-transform ${
                      drawerGroup === 'resources' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {drawerGroup === 'resources' && (
                  <div className="mt-2.5 pl-3 space-y-2 border-l border-slate-200">
                    {RESOURCE_MENU_ITEMS.map((item) => (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onOpenResource(item.slug);
                        }}
                        className={`block w-full text-left py-1.5 text-sm cursor-pointer ${
                          activeSection === 'resources' && activeResourceSlug === item.slug
                            ? 'text-[#0B57D0] font-semibold'
                            : 'text-slate-600 hover:text-[#0B57D0]'
                        }`}
                      >
                        {item.title}
                      </button>
                    ))}
                    {onOpenFounderGuide && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onOpenFounderGuide();
                        }}
                        className="block w-full text-left py-1.5 text-sm text-slate-600 hover:text-[#0B57D0] cursor-pointer"
                      >
                        Founder Security Guide
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenCommunity();
                }}
                className={`w-full flex items-center justify-between py-4 text-lg font-semibold cursor-pointer ${
                  activeSection === 'community' ? 'text-[#0B57D0]' : 'text-slate-900'
                }`}
              >
                <span>Community</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenPricing();
                }}
                className={`w-full flex items-center justify-between py-4 text-lg font-semibold cursor-pointer ${
                  activeSection === 'pricing' ? 'text-[#0B57D0]' : 'text-slate-900'
                }`}
              >
                <span>Pricing</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenSecurity();
                }}
                className={`w-full flex items-center justify-between py-4 text-lg font-semibold cursor-pointer ${
                  activeSection === 'security' ? 'text-[#0B57D0]' : 'text-slate-900'
                }`}
              >
                <span>Security</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="p-4 sm:px-8 border-t border-slate-200/80 bg-white shrink-0">
              <div className="max-w-3xl mx-auto grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAuth('login');
                  }}
                  className="h-12 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAuth('signup');
                  }}
                  className="h-12 rounded-full bg-[#0B1F4A] text-white hover:bg-[#0B57D0] text-sm font-semibold cursor-pointer"
                >
                  {isAuthenticated ? 'Open workspace' : 'Get started'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
