import { redirect } from 'next/navigation';

export default function PdfReportsRedirect() {
  redirect('/settings/reports-layout?tab=pdf');
}
