import { redirect } from 'next/navigation';

export default function ImagesSettingsPage() {
  redirect('/settings/reports-layout?tab=pdf');
}
