import { Suspense } from 'react';
import AppShell from '@/components/AppShell';

// Prevent search engines from indexing the auth-gated app shell
export const metadata = {
  robots: { index: false, follow: false },
};

export default function AppPage() {
  return (
    <Suspense>
      <AppShell />
    </Suspense>
  );
}
