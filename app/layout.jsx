import './globals.css';

export const metadata = {
  metadataBase: new URL('https://bordly.app'),
  title: {
    default: 'Bordly',
    template: '%s | Bordly',
  },
  description: 'Bordly is the team workspace for tickets, personal tasks, and notes — unified in real time. Stop running your team on Slack threads.',
  keywords: ['team management', 'kanban board', 'project management', 'task tracker', 'team collaboration', 'bug tracker', 'browser extension'],
  authors: [{ name: 'Bordly' }],
  creator: 'Bordly',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://bordly.app',
    siteName: 'Bordly',
    title: 'Bordly — Team Workspace That Keeps Everyone Aligned',
    description: 'Tickets, tasks, and notes — unified in real time. Used by 2,400+ teams. Free to start.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Bordly — Team Workspace' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Bordly — Team Workspace',
    description: 'Tickets, tasks, and notes — unified in real time. Free to start.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
  },
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f5f4f0',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href={process.env.NEXT_PUBLIC_SUPABASE_URL || ''} />
      </head>
      <body>{children}</body>
    </html>
  );
}
