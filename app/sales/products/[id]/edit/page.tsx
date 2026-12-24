'use client';

export const dynamic = 'force-dynamic';

import { useParams } from 'next/navigation';
import { LocationProvider } from '@/lib/location-context';
import ProductFormPage from '../../../../warehouse/products/ProductFormPage';

function SalesEditProductInner() {
  const params = useParams();
  const id = String(params?.id || '');
  return (
    <ProductFormPage productId={id} listHref="/sales/products" companyWide />
  );
}

export default function SalesEditProductPage() {
  return (
    <LocationProvider allowAll allowAllUsers>
      <SalesEditProductInner />
    </LocationProvider>
  );
}
