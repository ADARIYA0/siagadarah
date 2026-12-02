import '@/styles/rs.css';
import RsFace from '@/components/rs/face';

/* PWA hanya untuk petugas RS / UTD: manifest dipasang di wajah ini saja. */
export const metadata = {
  title: 'SIAGADARAH — Dashboard petugas',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'SIAGADARAH', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-180.png' }
};

export default function RsLayout({ children }) {
  return <RsFace>{children}</RsFace>;
}
