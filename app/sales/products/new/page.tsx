'use client';

export const dynamic = 'force-dynamic';

import { LocationProvider } from '@/lib/location-context';
import ProductFormPage from '../../../warehouse/products/ProductFormPage';

export default function SalesNewProductPage() {
  return (
    <LocationProvider allowAll allowAllUsers>
      <ProductFormPage listHref="/sales/products" companyWide />
    </LocationProvider>
  );
}
