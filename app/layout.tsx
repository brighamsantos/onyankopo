/// <reference types="react" />
import React from 'react'
import { Analytics } from '@vercel/analytics/react'
import { Geist, Geist_Mono } from 'next/font/google'

// Minimal ambient for build-time checks when @types/node isn't installed
declare const process:
  | undefined
  | {
      env?: {
        NODE_ENV?: string
      }
    }
import type { Metadata, Viewport } from 'next'

const geistSans = Geist({ subsets: ['latin'] })
const geistMono = Geist_Mono({ subsets: ['latin'] })

declare module '*.css'
declare module './globals.css'

// CSS side-effect import: suppress TS when no global declaration file is present
// @ts-ignore
import './globals.css'

export const metadata: Metadata = {
  title: 'SHIFT Map Planner',
  description:
    'Interactive hexagonal map planner for coordinating alliance territory and building locations.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return React.createElement(
    'html',
    {
      lang: 'en',
      className: `${geistSans.className} ${geistMono.className} bg-background`,
    },
    React.createElement(
      'body',
      { className: 'font-sans antialiased' },
      children,
      typeof process !== 'undefined' && process.env?.NODE_ENV === 'production'
        ? React.createElement(Analytics)
        : null
    )
  )
}
