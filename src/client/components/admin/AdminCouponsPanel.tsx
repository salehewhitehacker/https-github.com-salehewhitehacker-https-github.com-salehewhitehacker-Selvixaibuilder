import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Ticket } from 'lucide-react';
import { createCouponApi, fetchCouponsApi, toggleCouponApi } from '../../services/enterpriseAdminApi.ts';

interface AdminCouponsPanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminCouponsPanel: React.FC<AdminCouponsPanelProps> = ({ token, canEdit, onNotify }) => {
  const [coupons, setCoupons] = useState<Awaited<ReturnType<typeof fetchCouponsApi>>['coupons']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState('percent');
  const [discountValue, setDiscountValue] = useState(20);
  const [maxUses, setMaxUses] = useState(100);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCouponsApi(token);
      setCoupons(res.coupons);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load coupons.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleCreate = async () => {
    if (!canEdit || !code.trim()) return;
    try {
      await createCouponApi(token, { code, description, discountType, discountValue, maxUses });
      onNotify('ok', `Coupon ${code.toUpperCase()} created.`);
      setCode('');
      setDescription('');
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to create coupon.');
    }
  };

  const handleToggle = async (id: number, isActive: boolean) => {
    if (!canEdit) return;
    try {
      await toggleCouponApi(token, id, isActive);
      onNotify('ok', `Coupon ${isActive ? 'activated' : 'paused'}.`);
      void load();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to update coupon.');
    }
  };

  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Ticket className="w-5 h-5 text-[#F59E0B]" />
          <span>Discount Codes &amp; Coupons</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Create promotional discount codes and bonus credit vouchers tracked in PostgreSQL.
        </p>
      </div>

      {canEdit && (
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="SELVIX20"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21] font-mono uppercase"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
          >
            <option value="percent">Percent (%)</option>
            <option value="fixed_usd">Fixed USD ($)</option>
            <option value="credits">Bonus Credits</option>
          </select>
          <input
            type="number"
            min={1}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            placeholder="Value"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
          />
          <input
            type="number"
            min={1}
            value={maxUses}
            onChange={(e) => setMaxUses(Number(e.target.value))}
            placeholder="Max uses"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070E21]"
          />
          <button
            type="button"
            onClick={() => void handleCreate()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create</span>
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] overflow-hidden">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading coupons...
          </div>
        ) : error ? (
          <div className="p-5 flex items-center justify-between gap-4 text-xs text-red-600 dark:text-red-300 bg-red-50/70 dark:bg-red-950/20">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
            >
              Retry
            </button>
          </div>
        ) : coupons.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">No discount codes created yet.</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 text-xs">
            {coupons.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-mono font-bold text-[#F59E0B]">{c.code}</div>
                  <div className="text-[11px] text-slate-500">
                    {c.discountType === 'percent' ? `${c.discountValue}% off` : c.discountType === 'fixed_usd' ? `$${c.discountValue} off` : `+${c.discountValue} credits`}
                    {' · '}{c.usedCount} / {c.maxUses} used
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => void handleToggle(c.id, !c.isActive)}
                  className={`px-3 py-1 rounded-md text-[11px] font-bold ${
                    c.isActive ? 'bg-emerald-500/20 text-emerald-500' : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                  }`}
                >
                  {c.isActive ? 'ACTIVE' : 'PAUSED'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
