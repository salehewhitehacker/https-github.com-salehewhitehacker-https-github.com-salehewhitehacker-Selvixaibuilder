import React from 'react';
import { BarChart3, CreditCard, Menu } from 'lucide-react';
import type { AIUsageRecord, UserProfile } from '../../shared/types/models.ts';

interface UsagePageProps {
  usageRecords: AIUsageRecord[];
  userProfile: UserProfile;
  aiConfigured: boolean | null;
  onOpenPlans: () => void;
  onOpenMobileMenu: () => void;
}

export const UsagePage: React.FC<UsagePageProps> = ({
  usageRecords,
  userProfile,
  aiConfigured,
  onOpenPlans,
  onOpenMobileMenu,
}) => {
  const totalRequests = usageRecords.length;
  const totalTokens = usageRecords.reduce((sum, r) => sum + r.totalTokens, 0);
  const totalCredits = usageRecords.reduce((sum, r) => sum + r.creditsUsed, 0);
  const successCount = usageRecords.filter((r) => r.status === 'success').length;
  const totalAllowance = (userProfile.monthlyCreditsLimit ?? 30) + (userProfile.topUpCredits ?? 0);
  const remainingCredits = Math.max(0, totalAllowance - totalCredits);

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#050B1A]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070E21] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Usage &amp; AI Credits
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
            Plan: {userProfile.planTier}
          </span>
          <button
            type="button"
            onClick={onOpenPlans}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Plans &amp; Buy Credits</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">AI Requests Logged</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {totalRequests}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {successCount} completed
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Total Tokens Consumed</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {totalTokens.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Engine: SELVIX AI
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Credits Remaining</div>
            <div className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">
              {remainingCredits.toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {totalAllowance.toLocaleString()}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {totalCredits} used · 1 credit / 1k tokens
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Server AI Engine</div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-2">
              {aiConfigured === null
                ? 'Checking...'
                : aiConfigured
                ? 'Configured'
                : 'Not Configured'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              SELVIX AI Orchestration Engine
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <BarChart3 className="w-4 h-4 text-orange-500" />
              <span>Generation Ledger</span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Tracked locally in MVP workspace
            </span>
          </div>

          {usageRecords.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No AI generations recorded yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit a prompt from the Dashboard or AI Builder workspace to track token usage here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#060D1E] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Project</th>
                    <th className="py-3 px-4 font-semibold">Mode</th>
                    <th className="py-3 px-4 font-semibold">Engine</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Tokens</th>
                    <th className="py-3 px-4 font-semibold text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {usageRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0B152E]/60">
                      <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(rec.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {rec.projectName}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">
                        {rec.mode}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        SELVIX AI
                      </td>
                      <td className="py-3 px-4 font-semibold">
                        <span
                          className={
                            rec.status === 'success'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }
                        >
                          {rec.status === 'success' ? 'Success' : 'Failed'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {rec.totalTokens.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-orange-600 dark:text-orange-400">
                        {rec.creditsUsed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
