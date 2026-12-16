import { redirect } from 'next/navigation';

export default function AccountingPdfReportsRedirect() {
  redirect('/settings/reports-layout?tab=pdf');
}
