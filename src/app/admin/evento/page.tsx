'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import EventoEditor from '@/components/admin/EventoEditor';
import { puedeGestionar, rolEn, type Acceso } from '@/lib/ie-datos';

function Contenido({ acceso }: { acceso: Acceso }) {
  const id = useSearchParams().get('id');
  const permitido = id ? puedeGestionar(rolEn(acceso, id)) : acceso.admin;
  if (!permitido) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        {id ? 'No tienes permiso para configurar este evento.' : 'Solo la administradora general puede crear eventos.'}{' '}
        <Link href="/admin" className="font-semibold underline">Volver a mis eventos</Link>
      </div>
    );
  }
  // La clave fuerza a recargar el editor al pasar de "nuevo" a un evento guardado
  return <EventoEditor key={id || 'nuevo'} id={id} esAdmin={acceso.admin} />;
}

export default function EventoPage() {
  return (
    <AdminShell soloAdmin={false}>
      {(acceso) => (
        <Suspense fallback={<p className="mt-10 text-center text-sm text-slate-500">Cargando...</p>}>
          <Contenido acceso={acceso} />
        </Suspense>
      )}
    </AdminShell>
  );
}
