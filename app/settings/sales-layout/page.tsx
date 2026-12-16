import { redirect } from 'next/navigation';

export default function SalesLayoutRedirect() {
  redirect('/settings/reports-layout?tab=sales');
}
