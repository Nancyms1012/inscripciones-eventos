'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import EventoEditor from '@/components/admin/EventoEditor';

function Contenido() {
  const id = useSearchParams().get('id');
  // La clave fuerza a recargar el editor al pasar de "nuevo" a un evento guardado
  return <EventoEditor key={id || 'nuevo'} id={id} />;
}

export default function EventoPage() {
  return (
    <AdminShell>
      {() => (
        <Suspense fallback={<p className="mt-10 text-center text-sm text-slate-500">Cargando...</p>}>
          <Contenido />
        </Suspense>
      )}
    </AdminShell>
  );
}
