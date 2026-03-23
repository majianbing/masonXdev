import { redirect } from 'next/navigation';

// Root: redirect to dashboard (authenticated entry point).
// Unauthenticated users are redirected to /login by the dashboard page.
export default function RootPage() {
  redirect('/dashboard');
}
