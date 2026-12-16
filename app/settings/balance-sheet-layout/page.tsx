import { redirect } from 'next/navigation';

export default function BalanceSheetLayoutRedirect() {
  redirect('/settings/reports-layout?tab=financial');
}
