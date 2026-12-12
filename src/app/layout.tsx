import type { Metadata, Viewport } from 'next'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './globals.css'
import { site } from '@/lib/site'

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  appleWebApp: { capable: true, title: site.name, statusBarStyle: 'default' },
  openGraph: { title: site.name, description: site.tagline, locale: 'ko_KR', type: 'website' },
}

export const viewport: Viewport = {
  themeColor: '#ebe4df',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
  // 앱처럼 쓰기: 글 칸을 누를 때 저절로 확대되거나 손가락으로 확대되지 않게 (사용자 요청 2026-12-12).
  // 글자는 화면 설정의 글자 크기로 키운다
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  )
}
