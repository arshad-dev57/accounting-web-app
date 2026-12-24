'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useState } from 'react';
import { Boxes, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { SETTINGS_SAVE_EVENT } from '../nav';

type InventorySettings = {
  allowNegativeStock: boolean;
  valuationMethod?: string;
};

export default function StockSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/warehouse/inventory/settings', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to load stock settings');
      }
      const settings = (data.data || {}) as InventorySettings;
      setAllowNegativeStock(Boolean(settings.allowNegativeStock));
    } catch (err: any) {
      toast.error(err.message || 'Failed to load stock settings');
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/warehouse/inventory/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowNegativeStock }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to save stock settings');
      }
      setAllowNegativeStock(Boolean(data.data?.allowNegativeStock));
      toast.success(
        data.data?.allowNegativeStock
          ? 'Negative stock is allowed for this company'
          : 'Negative stock is blocked for this company'
      );
    } catch (err: any) {
      toast.error(err.message || 'Failed to save stock settings');
    } finally {
      setSaving(false);
    }
  }, [allowNegativeStock, saving]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onSave = () => {
      void save();
    };
    window.addEventListener(SETTINGS_SAVE_EVENT, onSave);
    return () => window.removeEventListener(SETTINGS_SAVE_EVENT, onSave);
  }, [save]);

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Boxes className="w-6 h-6 text-[#014582]" />
          Stock
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Control whether items can go below zero during sales and stock out.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 md:p-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading stock settings…
          </div>
        ) : (
          <label className="flex items-start gap-4 cursor-pointer">
            <button
              type="button"
              role="switch"
              aria-checked={allowNegativeStock}
              onClick={() => setAllowNegativeStock((v) => !v)}
              className={`relative mt-0.5 h-7 w-12 rounded-full transition-colors ${
                allowNegativeStock ? 'bg-[#014582]' : 'bg-gray-300'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  allowNegativeStock ? 'translate-x-5' : ''
                }`}
              />
            </button>
            <span>
              <span className="block text-sm font-semibold text-gray-900">Allow negative stock</span>
              <span className="block text-xs text-gray-500 mt-1 leading-relaxed">
                When this is on, item quantity can go below zero on POS, sales, and stock out.
                When it is off, the system blocks any movement that would make stock negative.
              </span>
            </span>
          </label>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => void save()}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#014582] px-4 py-2 text-sm font-semibold text-white hover:bg-[#01366a] disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
