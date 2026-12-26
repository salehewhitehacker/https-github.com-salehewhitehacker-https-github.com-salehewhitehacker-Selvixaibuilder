import React, { useMemo } from 'react';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import type {
  DomainConfigDTO,
  ResourceSlug,
  SolutionPageDTO,
} from '../../shared/types/models.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';
import { useSeasonalTheme } from '../hooks/useSeasonalTheme.tsx';
import { ChristmasSnowCanvas } from './christmas/ChristmasSnowCanvas.tsx';
import {
  ChristmasBrandHat,
  ChristmasFairyLightsBar,
} from './christmas/ChristmasDecorations.tsx';

interface PublicPageFooterProps {
  domainConfig: DomainConfigDTO;
  solutionsPages?: SolutionPageDTO[];
  onBackHome: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
  onOpenSolution: (slug: string) => void;
  onOpenCapabilities: () => void;
  onOpenCommunity: () => void;
  onOpenResource: (slug: ResourceSlug) => void;
  onOpenPricing: () => void;
  onOpenSecurity: () => void;
  onOpenFounderGuide?: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

export const PublicPageFooter: React.FC<PublicPageFooterProps> = ({
  domainConfig,
  solutionsPages,
  onBackHome,
  onOpenAuth,
  onOpenSolution,
  onOpenCapabilities,
  onOpenCommunity,
  onOpenResource,
  onOpenPricing,
  onOpenSecurity,
  onOpenFounderGuide,
  onOpenLegal,
}) => {
  const { isChristmas } = useSeasonalTheme();
  const activeSolutions = useMemo(() => {
    const active = (solutionsPages ?? []).filter((p) => p.isActive);
    return active.length > 0 ? active : DEFAULT_SOLUTIONS_PAGES;
  }, [solutionsPages]);

  return (
    <footer
      className={`relative overflow-hidden text-slate-300 border-t ${
        isChristmas
          ? 'bg-gradient-to-b from-[#071B49] via-[#061334] to-[#05070D] border-[#258BFF]/30 pt-3 pb-12'
          : 'bg-[#05070D] border-white/10 pt-14 pb-12'
      } px-4 sm:px-8`}
    >
      {isChristmas && (
        <>
          <ChristmasSnowCanvas
            intensity="subtle"
            className="absolute inset-0 w-full h-full opacity-60 z-0"
          />
          <ChristmasFairyLightsBar className="relative z-10 max-w-6xl mx-auto mb-9 opacity-90" />
        </>
      )}
      <div className="relative z-10 max-w-6xl mx-auto space-y-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 cursor-pointer text-left"
          >
            <div className="relative inline-flex shrink-0">
              <BrandLogo size={30} />
              {isChristmas && (
                <ChristmasBrandHat
                  size={20}
                  className="absolute -top-2.5 -right-2.5 rotate-[14deg] drop-shadow-xs"
                />
              )}
            </div>
            <div className="flex flex-col">
              <span className="font-display font-bold text-base text-white leading-tight">
                {isChristmas ? 'SELVIX AI BUILDER' : 'Selvix AI Builder'}
              </span>
              {isChristmas && (
                <span className="text-[11px] text-blue-200/80">
                  Innovating Today, Building Tomorrow.
                </span>
              )}
            </div>
          </button>
          <div data-no-translate="true" className="text-xs text-slate-400 font-mono">
            {domainConfig.studioDomain} · {domainConfig.supportEmail}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="font-bold text-white">Product</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="hover:text-white cursor-pointer"
                >
                  AI App Builder
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCapabilities}
                  className="hover:text-white cursor-pointer"
                >
                  Capabilities
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="hover:text-white cursor-pointer"
                >
                  Plans &amp; Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenResource('hosting')}
                  className="hover:text-white cursor-pointer"
                >
                  Native Hosting
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-bold text-white">Solutions</div>
            <ul className="space-y-2 text-slate-400">
              {activeSolutions.map((item) => (
                <li key={item.slug}>
                  <button
                    type="button"
                    onClick={() => onOpenSolution(item.slug)}
                    className="hover:text-white text-left cursor-pointer"
                  >
                    {item.menuLabel}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-bold text-white">Resources</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenResource('architecture')}
                  className="hover:text-white text-left cursor-pointer"
                >
                  Multi-Agent Architecture
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenResource('payments')}
                  className="hover:text-white text-left cursor-pointer"
                >
                  Local &amp; Global Payments
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenResource('connectors')}
                  className="hover:text-white text-left cursor-pointer"
                >
                  Connectors &amp; APIs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCommunity}
                  className="hover:text-white text-left cursor-pointer"
                >
                  Builder Community
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-bold text-white">Trust &amp; Legal</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={onOpenSecurity}
                  className="hover:text-white cursor-pointer"
                >
                  Security &amp; RLS
                </button>
              </li>
              {onOpenFounderGuide && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenFounderGuide}
                    className="hover:text-white text-left cursor-pointer"
                  >
                    Founder Security Guide
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="hover:text-white cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="hover:text-white cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
          <LanguageSelector variant="footer" />
          <span className="text-slate-500">
            © {new Date().getFullYear()} Selvix AI Builder. All rights reserved.
          </span>
        </div>
      </div>
    </footer>
  );
};
