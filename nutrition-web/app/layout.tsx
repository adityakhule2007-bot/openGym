import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
})

export const metadata: Metadata = {
  title: 'openGym Nutrition — Liquid Glass',
  description:
    'Offline-first Liquid Glass nutrition tracker with smart meal parsing, barcode scanning, recipe builder, NeuroFuel caffeine & training copilot, and 29-micronutrient tracking.',
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3eee4' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      data-og-glass="1"
      data-og-mode="dark"
      data-og-amoled="1"
      data-og-waves="1"
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <Script src="/liquid-glass/refraction.js?v=2" strategy="afterInteractive" />
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
