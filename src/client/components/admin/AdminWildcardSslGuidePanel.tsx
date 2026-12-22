import React, { useState } from 'react';
import { CheckCircle2, Copy, Globe, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { checkSslTxtRecordApi } from '../../services/enterpriseAdminApi.ts';

interface AdminWildcardSslGuidePanelProps {
  token: string;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

const CERTBOT_COMMAND = `sudo certbot certonly --manual --preferred-challenges dns \\
  -d "selvixtech.online" \\
  -d "*.selvixtech.online" \\
  -d "*.builder.selvixtech.online"`;

export const AdminWildcardSslGuidePanel: React.FC<AdminWildcardSslGuidePanelProps> = ({
  token,
  onNotify,
}) => {
  const [domain, setDomain] = useState('selvixtech.online');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkSslTxtRecordApi>> | null>(null);

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    onNotify('ok', 'Command copied to clipboard.');
  };

  const handleCheckDns = async () => {
    setChecking(true);
    try {
      const res = await checkSslTxtRecordApi(token, domain);
      setResult(res);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'DNS lookup failed.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#22D3EE]" />
          <span>Wildcard SSL Guide (cPanel DNS-01)</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Step-by-step runbook to issue Let&apos;s Encrypt wildcard TLS for <code className="font-mono">*.selvixtech.online</code> and <code className="font-mono">*.builder.selvixtech.online</code> on your VPS.
        </p>
      </div>

      <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <strong>Boundary Note:</strong> This dashboard cannot SSH into your live VPS or edit cPanel DNS directly, and never generates fake TXT tokens. Run Certbot on your VPS to get the real <code className="font-mono">_acme-challenge</code> value, then verify it below.
        </div>
      </div>

      {/* Step 1 */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
        <div className="font-bold text-sm">1. Run Certbot DNS-01 on Your VPS</div>
        <pre className="rounded-lg bg-[#070E21] text-cyan-200 p-3.5 overflow-x-auto font-mono text-[11px]">{CERTBOT_COMMAND}</pre>
        <button
          type="button"
          onClick={() => copy(CERTBOT_COMMAND)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 font-semibold hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <Copy className="w-3.5 h-3.5" /> Copy Certbot Command
        </button>
      </div>

      {/* Step 2: Live DNS TXT Verification */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3 text-xs">
        <div className="font-bold text-sm flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#22D3EE]" />
          <span>2. Verify cPanel DNS TXT Record Propagation</span>
        </div>
        <p className="text-slate-500 dark:text-slate-400">
          Add the exact <code className="font-mono">_acme-challenge</code> TXT record shown by Certbot in cPanel &rarr; DNS Zone Editor, wait 1&ndash;2 minutes, then test here before pressing Enter in Certbot.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="selvixtech.online"
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] font-mono"
          />
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckDns()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white font-semibold disabled:opacity-50"
          >
            {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>Check TXT Record</span>
          </button>
        </div>
        {result && (
          <div className={`rounded-lg border p-3 ${result.found ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/40 bg-amber-500/10 text-amber-400'}`}>
            <div className="font-mono font-semibold">{result.recordName || domain}</div>
            {result.found ? (
              <div className="mt-1 space-y-1">
                <div className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Found {result.values.length} TXT value(s):</div>
                {result.values.map((v, i) => (
                  <div key={i} className="font-mono text-[11px] break-all">{v}</div>
                ))}
              </div>
            ) : (
              <div className="mt-1">{result.error || 'No TXT record found yet.'}</div>
            )}
          </div>
        )}
      </div>

      {/* Step 3 */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-2 text-xs">
        <div className="font-bold text-sm">3. Reload Nginx &amp; Test HTTPS</div>
        <pre className="rounded-lg bg-[#070E21] text-slate-200 p-3.5 overflow-x-auto font-mono text-[11px]">{`sudo nginx -t && sudo systemctl reload nginx
curl -I https://smartphone.selvixtech.online`}</pre>
      </div>
    </div>
  );
};
