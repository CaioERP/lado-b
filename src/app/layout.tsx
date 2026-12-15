import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/lib/i18n/client';
import { getRequestMessages, getTranslations } from '@/lib/i18n/server';
import { getSiteUrl } from '@/lib/seo/site-url';
import './globals.css';

const archivo = Archivo({
  subsets: ['latin'],
  weight: 'variable',
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  const appName = t('appName');

  return {
    metadataBase: getSiteUrl(),
    title: {
      default: appName,
      template: `%s · ${appName}`,
    },
    description: t('metadataDescription'),
    applicationName: appName,
    robots: {
      index: false,
      follow: false,
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: appName,
    },
    icons: {
      icon: [
        { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#0F0F0E',
  colorScheme: 'dark',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, messages } = await getRequestMessages();

  return (
    <html lang={locale} className={archivo.variable}>
      <body className="min-h-dvh bg-vinil text-papel antialiased selection:bg-agulha selection:text-vinil">
        <I18nProvider locale={locale} messages={messages}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
