'use client';

import AdminShell from '@/components/admin/AdminShell';
import ListaEventos from '@/components/admin/ListaEventos';

export default function AdminPage() {
  return <AdminShell>{() => <ListaEventos />}</AdminShell>;
}
