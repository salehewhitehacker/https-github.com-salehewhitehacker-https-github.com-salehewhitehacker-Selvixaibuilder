import React from 'react';
import {
  BookOpen,
  Gift,
  Globe,
  HelpCircle,
  Menu,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppRoute } from '../../shared/types/models.ts';

interface HelpSupportPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenInvite: () => void;
  onOpenMobileMenu: () => void;
}

export const HelpSupportPage: React.FC<HelpSupportPageProps> = ({
  onNavigate,
  onOpenInvite,
  onOpenMobileMenu,
}) => {
  const topics = [
    {
      icon: Sparkles,
      title: 'Building with Selvix AI & Multimodal References',
      body: 'Use the + attachment menu in the prompt box to attach UI screenshots, PNG/JPG/WEBP images, PDF/DOCX specs, or existing code files. Selvix analyzes them with Gemini Vision and updates targeted project files.',
      actionLabel: 'Open AI Builder',
      onClick: () => onNavigate('builder'),
    },
    {
      icon: Globe,
      title: 'Publishing Live to .selvix.app & /app/:slug',
      body: 'Open any project and click Publish to bundle your React application on the server and launch an instant shareable live URL with automatic visitor analytics.',
      actionLabel: 'View My Projects',
      onClick: () => onNavigate('projects'),
    },
    {
      icon: Gift,
      title: 'Referral Program — Earn 100 Free Credits',
      body: 'Share your personal /invite/:code link or QR code. Once your friend registers and runs their first AI generation, your workspace automatically receives 100 bonus credits.',
      actionLabel: 'Open Invite Sheet',
      onClick: onOpenInvite,
    },
    {
      icon: ShieldCheck,
      title: 'Analytics Privacy & Security Architecture',
      body: 'SELVIX AI never stores raw visitor IP addresses in analytics logs. Visitors are anonymized using daily rotating SHA-256 hashes and isolated by PostgreSQL Row Level Security.',
      actionLabel: 'Open Analytics',
      onClick: () => onNavigate('analytics'),
    },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-[#05070D]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#155EEF]" />
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Help &amp; Support — Selvix Technology
            </h1>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#155EEF]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>SELVIX AI · Build. Grow. Analyze.</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              How can we help you build faster?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Explore platform guides below or reach out to Selvix Technology Support for billing, deployment, or custom workspace assistance.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {topics.map((t) => {
              const Icon = t.icon;
              return (
                <div
                  key={t.title}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-[#155EEF]/10 text-[#155EEF] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={t.onClick}
                    className="self-start text-xs font-semibold text-[#155EEF] dark:text-[#60A5FA] hover:underline"
                  >
                    {t.actionLabel} →
                  </button>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Legal &amp; Platform Policies
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Review the full Privacy Policy and Terms of Service governing Selvix AI Builder.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
