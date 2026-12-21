import React, { useState } from 'react';
import { BookOpen, Check, Copy, ExternalLink, ShieldCheck } from 'lucide-react';

type SnippeDocTab = 'auth' | 'payments' | 'payouts' | 'webhooks' | 'sdks';

const SNIPPE_TABS: { id: SnippeDocTab; label: string }[] = [
  { id: 'auth', label: 'Auth' },
  { id: 'payments', label: 'Payments' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'sdks', label: 'SDKs' },
];

const SNIPPE_PAYMENT_CURL = `curl -X POST https://api.snippe.sh/v1/payments \\
  -H "Authorization: Bearer snp_your_api_key_here" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: unique_order_uuid" \\
  -d '{
    "payment_type": "mobile",
    "details": {
      "amount": 5000,
      "currency": "TZS"
    },
    "phone_number": "255712345678"
  }'`;

const SNIPPE_PAYOUT_CURL = `curl -X POST https://api.snippe.sh/v1/payouts/send \\
  -H "Authorization: Bearer snp_your_api_key_here" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: unique_payout_uuid"`;

const SNIPPE_WEBHOOK_HEADERS = `Content-Type: application/json
X-Webhook-Event: payment.completed
X-Webhook-Timestamp: 1760000000
X-Webhook-Signature: <hmac_sha256_signature>`;

export const SnippeDocsPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SnippeDocTab>('auth');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#070B14] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA]" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Snippe.sh API Documentation
          </span>
        </div>
        <a
          href="https://docs.snippe.sh"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
        >
          <span>docs.snippe.sh</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
        {SNIPPE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'auth' && (
        <div className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Base URL
              </div>
              <code className="font-mono text-[11px] text-slate-900 dark:text-white select-all">
                https://api.snippe.sh
              </code>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Authorization Header
              </div>
              <code className="font-mono text-[11px] text-slate-900 dark:text-white break-all select-all">
                Authorization: Bearer snp_...
              </code>
            </div>
          </div>
          <p>
            Generate your API key in the Snippe Dashboard under{' '}
            <strong className="text-slate-900 dark:text-white">Settings → API Keys</strong>.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[
              'collection:read',
              'collection:create',
              'disbursement:read',
              'disbursement:create',
            ].map((scope) => (
              <code
                key={scope}
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] font-mono text-[10px] text-slate-700 dark:text-slate-300"
              >
                {scope}
              </code>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Collect mobile money USSD push payments across{' '}
            <strong className="text-slate-900 dark:text-white">
              M-Pesa, Airtel Money, Mixx by Yas, and Halotel
            </strong>
            . Currency is <code className="font-mono">TZS</code> (integer, minimum{' '}
            <code className="font-mono">500</code>). Always pass an{' '}
            <code className="font-mono">Idempotency-Key</code> header to prevent duplicates.
          </p>
          <div className="relative rounded-xl border border-slate-200 dark:border-white/10 bg-[#0B1120] p-3">
            <button
              type="button"
              onClick={() => handleCopy('payments-curl', SNIPPE_PAYMENT_CURL)}
              className="absolute top-2 right-2 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title="Copy cURL example"
            >
              {copiedId === 'payments-curl' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <pre className="font-mono text-[10px] text-slate-200 overflow-x-auto pr-7 leading-relaxed">
              {SNIPPE_PAYMENT_CURL}
            </pre>
          </div>
          <div className="grid sm:grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              POST /v1/payments
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payments/{'{reference}'}
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              POST /v1/payments/{'{reference}'}/push
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payments/balance
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payments (limit, offset)
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payments/search
            </div>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Status flow: <code className="font-mono">pending</code> →{' '}
            <code className="font-mono">completed</code> or{' '}
            <code className="font-mono">failed</code> after the customer authorizes via USSD PIN.
          </p>
        </div>
      )}

      {activeTab === 'payouts' && (
        <div className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Send disbursements to Tanzanian mobile money wallets or major local bank accounts.
          </p>
          <div className="relative rounded-xl border border-slate-200 dark:border-white/10 bg-[#0B1120] p-3">
            <button
              type="button"
              onClick={() => handleCopy('payout-curl', SNIPPE_PAYOUT_CURL)}
              className="absolute top-2 right-2 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title="Copy payout request example"
            >
              {copiedId === 'payout-curl' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <pre className="font-mono text-[10px] text-slate-200 overflow-x-auto pr-7 leading-relaxed">
              {SNIPPE_PAYOUT_CURL}
            </pre>
          </div>
          <div className="grid sm:grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              POST /v1/payouts/send
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payouts
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payouts/{'{reference}'}
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
              GET /v1/payouts/fee
            </div>
          </div>
        </div>
      )}

      {activeTab === 'webhooks' && (
        <div className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Snippe notifies your server in real time for{' '}
            <code className="font-mono">payment.completed</code>,{' '}
            <code className="font-mono">payment.failed</code>, and{' '}
            <code className="font-mono">payout.completed</code> events.
          </p>
          <div className="relative rounded-xl border border-slate-200 dark:border-white/10 bg-[#0B1120] p-3">
            <button
              type="button"
              onClick={() => handleCopy('webhook-hdr', SNIPPE_WEBHOOK_HEADERS)}
              className="absolute top-2 right-2 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title="Copy webhook headers"
            >
              {copiedId === 'webhook-hdr' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <pre className="font-mono text-[10px] text-slate-200 overflow-x-auto pr-7 leading-relaxed">
              {SNIPPE_WEBHOOK_HEADERS}
            </pre>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-blue-200/80 dark:border-blue-500/20 bg-blue-50/70 dark:bg-blue-950/30 p-2.5 text-[11px] text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
            <span>
              Always verify <code className="font-mono">X-Webhook-Signature</code> with{' '}
              <strong>HMAC-SHA256</strong> using your webhook signing key (
              <code className="font-mono">whsec_...</code>) against the timestamp and raw JSON
              request body. Official Snippe SDKs handle verification automatically.
            </span>
          </div>
        </div>
      )}

      {activeTab === 'sdks' && (
        <div className="space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="grid gap-1.5">
            {[
              { lang: 'Node.js / TypeScript (18+)', pkg: 'npm install @snippe/sdk' },
              { lang: 'Python (sync & async)', pkg: 'pip install snippe' },
              { lang: 'PHP (8.1+)', pkg: 'composer require snippe/snippe-php' },
            ].map((sdk) => (
              <div
                key={sdk.pkg}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1322] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                    {sdk.lang}
                  </div>
                  <code className="font-mono text-[11px] text-slate-900 dark:text-white">
                    {sdk.pkg}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(sdk.pkg, sdk.pkg)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-[#0B57D0] cursor-pointer shrink-0"
                  title={`Copy ${sdk.pkg}`}
                >
                  {copiedId === sdk.pkg ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Plugins are also available for WordPress/WooCommerce and WHMCS.
          </p>
        </div>
      )}
    </div>
  );
};
