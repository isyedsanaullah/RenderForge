import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/space-grotesk';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { SITE_PROFILE } from '@/content/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_PROFILE.domain),
  title: {
    default: `${SITE_PROFILE.brandName} — ${SITE_PROFILE.ownerName} | SaaS & POS Systems Engineering`,
    template: `%s | ${SITE_PROFILE.brandName}`,
  },
  description: SITE_PROFILE.subheadline,
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_PROFILE.domain,
    siteName: SITE_PROFILE.brandName,
    title: `${SITE_PROFILE.brandName} — SaaS, Offline-First POS & Enterprise Engineering`,
    description: SITE_PROFILE.subheadline,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_PROFILE.brandName} — ${SITE_PROFILE.ownerName}`,
    description: SITE_PROFILE.subheadline,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: SITE_PROFILE.brandName,
        url: SITE_PROFILE.domain,
        email: SITE_PROFILE.email,
        sameAs: [SITE_PROFILE.githubUrl],
      },
      {
        '@type': 'Person',
        name: SITE_PROFILE.ownerName,
        jobTitle: SITE_PROFILE.role,
        url: SITE_PROFILE.domain,
        email: SITE_PROFILE.email,
        sameAs: [SITE_PROFILE.githubUrl],
      },
    ],
  };

  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen flex-col bg-[#050507] text-[#FAFAFA] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Navbar />
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
