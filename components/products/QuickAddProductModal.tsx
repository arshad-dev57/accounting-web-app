'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, Package, X } from 'lucide-react';
import { categoryService, type Category } from '@/api/category/route';
import { productService, getProductId, type Product } from '@/api/product/route';
import { stockService } from '@/api/stock/routes';
import { useLocationOptional } from '@/lib/location-context';

function catId(c: Category) {
  return String(c.id || c._id || '');
}

export function QuickAddProductModal({
  onCreated,
  onCancel,
}: {
  onCreated: (product: Product) => void;
  onCancel: () => void;
}) {
  const locationCtx = useLocationOptional();
  const [name, setName] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [openingStock, setOpeningStock] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    categoryService
      .getCategories({ tree: false })
      .then((rows) => {
        if (!cancelled) setCategories(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const parentCategories = useMemo(
    () => categories.filter((c) => !c.parentId && catId(c)),
    [categories]
  );
  const subCategories = useMemo(
    () =>
      categories.filter(
        (c) => categoryId && String(c.parentId || '') === String(categoryId) && catId(c)
      ),
    [categories, categoryId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Product name is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = new FormData();
      payload.append('name', trimmed);
      payload.append('costPrice', String(costPrice === '' ? 0 : Number(costPrice) || 0));
      payload.append('sellingPrice', String(sellingPrice === '' ? 0 : Number(sellingPrice) || 0));
      const resolvedCategory = subCategoryId || categoryId;
      if (resolvedCategory) payload.append('categoryId', resolvedCategory);
      if (subCategoryId) payload.append('subCategoryId', subCategoryId);
      if (locationCtx?.locationIdForApi) {
        payload.append('locationId', locationCtx.locationIdForApi);
      }

      const created = await productService.createProduct(payload);
      const productId = getProductId(created);
      const qty = Number(openingStock);
      if (productId && Number.isFinite(qty) && qty > 0) {
        try {
          await stockService.addStock({
            productId,
            stockType: 'bulk',
            quantity: qty,
            stockSourceReason: 'opening_stock',
            unitCost: costPrice === '' ? 0 : Number(costPrice) || 0,
            locationId: locationCtx?.locationIdForApi || undefined,
            notes: 'Opening stock from sales invoice quick add',
          });
          created.currentStock = qty;
        } catch (stockErr: any) {
          created.currentStock = 0;
          console.error('Opening stock failed after product create:', stockErr);
          alert(
            stockErr?.message ||
              'Product was added to inventory, but opening stock could not be posted.'
          );
        }
      }
      onCreated(created);
    } catch (err: any) {
      setError(err?.message || 'Failed to add product');
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#014582]/10 rounded-lg">
              <Package className="w-5 h-5 text-[#014582]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800">Add product</h3>
              <p className="text-xs text-gray-500">Only name is required. Other fields are optional.</p>
            </div>
          </div>
          <button type="button" onClick={onCancel} className="p-1.5 hover:bg-gray-200 rounded-lg">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto max-h-[calc(90vh-80px)]">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product name"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cost price</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Sale price</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubCategoryId('');
                }}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
              >
                <option value="">No category</option>
                {parentCategories.map((c) => (
                  <option key={catId(c)} value={catId(c)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Subcategory</label>
              <select
                value={subCategoryId}
                onChange={(e) => setSubCategoryId(e.target.value)}
                disabled={!categoryId}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50 disabled:opacity-60"
              >
                <option value="">{categoryId ? 'No subcategory' : 'Select category first'}</option>
                {subCategories.map((c) => (
                  <option key={catId(c)} value={catId(c)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Initial stock</label>
            <input
              type="number"
              min="0"
              step="any"
              value={openingStock}
              onChange={(e) => setOpeningStock(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] disabled:opacity-60 flex items-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save product
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
