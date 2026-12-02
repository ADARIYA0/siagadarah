import '@/styles/admin.css';
import AdminFace from '@/components/admin/face';

export const metadata = { title: 'SIAGADARAH — Admin platform' };

export default function AdminLayout({ children }) {
  return <AdminFace>{children}</AdminFace>;
}
