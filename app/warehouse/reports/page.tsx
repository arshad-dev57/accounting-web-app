'use client';

export const dynamic = 'force-dynamic';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function WarehouseReportsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/warehouse/stock-ledger');
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-[320px]">
      <Loader2 className="w-8 h-8 animate-spin text-[#014582]" />
    </div>
  );
}

export { WarehouseReportsPage };
