import { redirect } from 'next/navigation';

export default function QuotationDesignRedirect() {
  redirect('/settings/reports-layout?tab=quotation');
}
