'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Edit,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  User,
  Wallet,
} from 'lucide-react';
import { customerService, type Customer } from '../../../../api/customer/route';
import { CustomerFormModal } from '@/components/customers/CustomerFormModal';
import { OpticalProfileSummary } from '@/components/customers/OpticalCustomerFields';
import { normalizeOpticalProfile } from '@/lib/optical-profile';

function statusClass(status: string) {
  switch (status) {
    case 'Active': return 'bg-green-100 text-green-700';
    case 'Inactive': return 'bg-gray-100 text-gray-700';
    case 'Blocked': return 'bg-red-100 text-red-700';
    case 'Pending': return 'bg-yellow-100 text-yellow-700';
    default: return 'bg-gray-100 text-gray-700';
  }
}

function addressLines(customer: Customer) {
  const address = customer.address;
  if (!address) return [];
  return [
    address.street,
    [address.city, address.state].filter(Boolean).join(', '),
    [address.postalCode, address.country].filter(Boolean).join(' '),
  ].filter(Boolean) as string[];
}

export default function CustomerDetailsPage() {
  const { id } = useParams() as { id: string };
  const pathname = usePathname();
  const customersHref = pathname?.startsWith('/sales') ? '/sales/customers' : '/warehouse/customers';
  const accountHref = `${customersHref}/${id}`;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await customerService.getCustomerById(id);
      setCustomer(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load customer');
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (data: Partial<Customer>) => {
    if (!customer) return;
    setSaving(true);
    try {
      await customerService.updateCustomer(customer._id || customer.id || id, data);
      setShowForm(false);
      await load();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to save customer');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#014582]" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <Link href={customersHref} className="inline-flex items-center gap-2 text-sm font-semibold text-[#014582] hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to Customers
        </Link>
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-base font-semibold text-gray-800">{error || 'Customer not found'}</p>
        </div>
      </div>
    );
  }

  const address = addressLines(customer);
  const optical = normalizeOpticalProfile(customer.opticalProfile);
  const recentOrders = (customer as Customer & { recentOrders?: Array<{ id: string; orderNumber: string; orderDate?: string; grandTotal?: number; orderStatus?: string }> }).recentOrders || [];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={customersHref} className="inline-flex items-center gap-2 text-sm font-semibold text-[#014582] hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to Customers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={accountHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Wallet className="h-3.5 w-3.5" />
            Account
          </Link>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#014582] px-3 py-2 text-xs font-semibold text-white hover:bg-[#01366a]"
          >
            <Edit className="h-3.5 w-3.5" />
            Edit details
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#014582]/10">
            <User className="h-7 w-7 text-[#014582]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-gray-900">{customer.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#014582]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#014582]">
                {customer.customerNumber}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(customer.status)}`}>
                {customer.status}
              </span>
              {customer.phone ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{customer.phone}</span>
              ) : null}
              {customer.email ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{customer.email}</span>
              ) : null}
            </div>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:min-w-[320px]">
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">Last exam</span>
              <b className="mt-1 block truncate text-sm text-gray-900">{optical.lastEyeExamDate || '—'}</b>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">PD</span>
              <b className="mt-1 block truncate text-sm text-gray-900">{optical.pd || '—'}</b>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">Doctor</span>
              <b className="mt-1 block truncate text-sm text-gray-900">{optical.doctorName || '—'}</b>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
            <Phone className="h-4 w-4 text-[#014582]" />
            Contact
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-gray-700">
              <Phone className="h-4 w-4 text-gray-400" />
              {customer.phone || 'No phone'}
            </div>
            <div className="flex items-center gap-2 text-gray-700">
              <Mail className="h-4 w-4 text-gray-400" />
              {customer.email || 'No email'}
            </div>
            {(customer.company || customer.companyName) ? (
              <div className="flex items-center gap-2 text-gray-700">
                <Building2 className="h-4 w-4 text-gray-400" />
                {customer.company || customer.companyName}
              </div>
            ) : null}
            {customer.taxId ? (
              <div className="flex items-center gap-2 text-gray-700">
                <FileText className="h-4 w-4 text-gray-400" />
                Tax ID: {customer.taxId}
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
            <MapPin className="h-4 w-4 text-[#014582]" />
            Address
          </h2>
          {address.length ? (
            <div className="space-y-1 text-sm text-gray-700">
              {address.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">No address saved</p>
          )}
          {customer.notes ? (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Customer notes</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{customer.notes}</p>
            </div>
          ) : null}
        </div>
      </div>

      <OpticalProfileSummary profile={customer.opticalProfile} showEmptyTables />

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
          <ShoppingBag className="h-4 w-4 text-[#014582]" />
          Recent orders
        </h2>
        {recentOrders.length === 0 ? (
          <p className="text-sm text-gray-400">No recent orders</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {recentOrders.map((order) => (
              <div key={order.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold text-gray-800">{order.orderNumber}</p>
                  <p className="text-xs text-gray-400">
                    {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-gray-700">Rs. {(order.grandTotal || 0).toLocaleString()}</p>
                  <p className="text-xs text-gray-400">{order.orderStatus}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <CustomerFormModal
          initialData={customer}
          onSave={handleSave}
          onCancel={() => setShowForm(false)}
          saving={saving}
        />
      )}
    </div>
  );
}
