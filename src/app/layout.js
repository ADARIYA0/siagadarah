import '@/styles/tokens.css';
import '@/styles/ui.css';
import '@/styles/common.css';
import Providers from '@/components/providers';

export const metadata = {
  title: 'SIAGADARAH — Panggilan darurat darah, sampai ke pendonor yang tepat',
  description: 'SIAGADARAH menyiarkan permintaan darah yang sudah dianonimkan ke pendonor yang cocok di sekitar rumah sakit, secara bergelombang.',
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='4' fill='%238A1F1A'/%3E%3Ccircle cx='23' cy='6' r='3.5' fill='%23F5F7F4'/%3E%3C/svg%3E" }
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#F5F7F4' };

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <a className="skip" href="#main">Lewati ke konten</a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
