import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { TooltipProvider } from '@footquant/ui/components/tooltip';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'FootQuant AI', template: '%s · FootQuant AI' },
  description:
    'Inteligencia estadística de fútbol: datos observados, estimaciones evaluadas y simulaciones claramente diferenciadas.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es-CO" className={`${geistSans.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
        >
          Saltar al contenido
        </a>
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
