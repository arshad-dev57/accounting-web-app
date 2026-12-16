import { redirect } from 'next/navigation';

export default function PurchaseLayoutRedirect() {
  redirect('/settings/reports-layout?tab=purchase');
}
