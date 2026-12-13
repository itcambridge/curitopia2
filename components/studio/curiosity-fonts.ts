import { Crimson_Pro, Lato, Source_Code_Pro } from 'next/font/google'

export const curiosityDisplay = Crimson_Pro({
  subsets: ['latin'],
  variable: '--font-curiosity-display',
  display: 'swap',
})

export const curiosityBody = Lato({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-curiosity-body',
  display: 'swap',
})

export const curiosityMono = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-curiosity-mono',
  display: 'swap',
})

export const curiosityFontClass = `${curiosityDisplay.variable} ${curiosityBody.variable} ${curiosityMono.variable} curiosity-workspace`
