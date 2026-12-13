import React, { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  Globe,
  Mail,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_LEGAL_DOCUMENTS,
  interpolateLegalDocument,
} from '../../shared/config/legalDefaults.ts';
import type {
  DomainConfigDTO,
  LegalDocumentId,
  LegalDocumentsBundleDTO,
} from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';

export interface ParsedLegalSection {
  id: string;
  heading: string;
  blocks: Array<
    | { type: 'subheading'; text: string }
    | { type: 'paragraph'; text: string }
    | { type: 'list'; items: string[] }
  >;
}

export function renderInlineLegalText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function parseLegalMarkdown(markdown: string): ParsedLegalSection[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: ParsedLegalSection[] = [];
  let current: ParsedLegalSection | null = null;
  let pendingList: string[] = [];

  const flushList = () => {
    if (pendingList.length > 0 && current) {
      current.blocks.push({ type: 'list', items: [...pendingList] });
      pendingList = [];
    }
  };

  const ensureSection = () => {
    if (!current) {
      current = {
        id: `section-${sections.length + 1}`,
        heading: 'Overview',
        blocks: [],
      };
      sections.push(current);
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('## ')) {
      flushList();
      const heading = line.slice(3).trim();
      const slug = heading
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      current = {
        id: `sec-${sections.length + 1}-${slug || 'info'}`,
        heading,
        blocks: [],
      };
      sections.push(current);
      continue;
    }

    if (line.startsWith('### ')) {
      flushList();
      ensureSection();
      current!.blocks.push({ type: 'subheading', text: line.slice(4).trim() });
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      ensureSection();
      pendingList.push(line.slice(2).trim());
      continue;
    }

    flushList();
    ensureSection();
    current!.blocks.push({ type: 'paragraph', text: line });
  }

  flushList();
  return sections;
}

interface LegalPageProps {
  docType: LegalDocumentId;
  legalDocuments?: LegalDocumentsBundleDTO | null;
  domainConfig: DomainConfigDTO;
  isAuthenticated: boolean;
  onSwitchDoc: (next: LegalDocumentId) => void;
  onBack: () => void;
  onOpenAuth: (mode: 'signup' | 'login') => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  docType,
  legalDocuments,
  domainConfig,
  isAuthenticated,
  onSwitchDoc,
  onBack,
  onOpenAuth,
}) => {
  const activeDoc = useMemo(() => {
    const bundle = legalDocuments || DEFAULT_LEGAL_DOCUMENTS;
    const raw = docType === 'terms' ? bundle.terms : bundle.privacy;
    return interpolateLegalDocument(raw, domainConfig);
  }, [docType, legalDocuments, domainConfig]);

  const sections = useMemo(
    () => parseLegalMarkdown(activeDoc.contentMarkdown),
    [activeDoc.contentMarkdown]
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [docType]);

  const isPrivacy = docType === 'privacy';
  const companionDoc: LegalDocumentId = isPrivacy ? 'terms' : 'privacy';

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] dark:bg-[#05070D] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Sticky Full-Page Header */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-slate-200/80 dark:border-white/10 bg-[#FAF9F6]/90 dark:bg-[#05070D]/90 backdrop-blur-xl shrink-0">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-300/80 dark:border-white/15 bg-white dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="hidden sm:flex items-center gap-2 text-left shrink-0 cursor-pointer"
            >
              <BrandLogo size={24} />
              <span className="font-display text-sm font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
                Selvix AI Builder
              </span>
            </button>
          </div>

          {/* Center Switcher: Privacy Policy vs Terms of Service */}
          <div className="hidden md:inline-flex items-center gap-1 p-1 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]">
            <button
              type="button"
              onClick={() => onSwitchDoc('privacy')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                isPrivacy
                  ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onSwitchDoc('terms')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                !isPrivacy
                  ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              Terms of Service
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSelector variant="compact" />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:bg-[#0B57D0] dark:hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="hidden sm:inline-flex px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="px-4 py-2 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:bg-[#0B57D0] dark:hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Get started
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="md:hidden px-4 pt-4">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]">
          <button
            type="button"
            onClick={() => onSwitchDoc('privacy')}
            className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isPrivacy
                ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onSwitchDoc('terms')}
            className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              !isPrivacy
                ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Terms of Service
          </button>
        </div>
      </div>

      {/* Editorial Hero Banner */}
      <section className="relative border-b border-slate-200/80 dark:border-white/10 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-30 dark:opacity-20"
          style={{
            background:
              'radial-gradient(60% 80% at 15% 15%, rgba(11, 87, 208, 0.25) 0%, transparent 70%), radial-gradient(50% 70% at 85% 20%, rgba(249, 115, 22, 0.18) 0%, transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-8 py-10 sm:py-14 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
            {isPrivacy ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <Scale className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isPrivacy ? 'Privacy & Data Protection' : 'Platform Terms & Conditions'}
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.1]">
            {activeDoc.title}
          </h1>

          {activeDoc.subtitle && (
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              {activeDoc.subtitle}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
              <span>Last updated:</span>{' '}
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {activeDoc.lastUpdatedLabel}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-orange-500" />
              <span>Domain:</span>{' '}
              <span data-no-translate="true" className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {domainConfig.studioDomain}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Contact:</span>{' '}
              <span data-no-translate="true" className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {domainConfig.supportEmail}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Main Full-Page Reading Body + Sticky Table of Contents */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Sticky Outline */}
          {sections.length > 1 && (
            <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0B1222] p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <FileText className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                <span>Contents</span>
              </div>
              <nav className="space-y-1 max-h-[60vh] overflow-y-auto pr-1">
                {sections.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className="block px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-[#0B57D0] dark:hover:text-[#60A5FA] transition-colors"
                  >
                    {sec.heading}
                  </a>
                ))}
              </nav>
            </aside>
          )}

          {/* Right Complete Legal Document */}
          <article
            className={`${
              sections.length > 1 ? 'lg:col-span-8' : 'lg:col-span-12'
            } space-y-6`}
          >
            <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0B1222] p-6 sm:p-10 shadow-xs space-y-10">
              {sections.map((sec) => (
                <section
                  key={sec.id}
                  id={sec.id}
                  className="scroll-mt-24 space-y-4 pb-8 border-b border-slate-100 dark:border-white/10 last:border-b-0 last:pb-0"
                >
                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {sec.heading}
                  </h2>

                  <div className="space-y-3.5 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-7">
                    {sec.blocks.map((block, bIdx) => {
                      if (block.type === 'subheading') {
                        return (
                          <h3
                            key={bIdx}
                            className="font-display text-base font-bold text-slate-900 dark:text-white pt-2"
                          >
                            {block.text}
                          </h3>
                        );
                      }
                      if (block.type === 'list') {
                        return (
                          <ul key={bIdx} className="space-y-2.5 pl-1">
                            {block.items.map((item, iIdx) => (
                              <li key={iIdx} className="flex items-start gap-3">
                                <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#0B57D0] dark:bg-[#60A5FA] shrink-0" />
                                <span>{renderInlineLegalText(item)}</span>
                              </li>
                            ))}
                          </ul>
                        );
                      }
                      return <p key={bIdx}>{renderInlineLegalText(block.text)}</p>;
                    })}
                  </div>
                </section>
              ))}
            </div>

            {/* Companion Policy & Support Card */}
            <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0B1222] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-950 dark:text-white">
                  {isPrivacy ? 'Read our Terms of Service' : 'Read our Privacy Policy'}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span>Questions or data requests? Contact</span>{' '}
                  <span
                    data-no-translate="true"
                    className="font-mono font-semibold text-[#0B57D0] dark:text-[#60A5FA]"
                  >
                    {domainConfig.supportEmail}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSwitchDoc(companionDoc)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-[#0B57D0] dark:hover:bg-slate-200 text-xs font-semibold shrink-0 transition-colors cursor-pointer"
              >
                <span>{isPrivacy ? 'Terms of Service' : 'Privacy Policy'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-white/10 py-6 px-4 sm:px-8 text-center text-xs text-slate-500 dark:text-slate-400">
        © {new Date().getFullYear()} Selvix AI Builder. All rights reserved.
      </footer>
    </div>
  );
};
