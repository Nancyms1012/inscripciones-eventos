'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import InscritosAdmin from '@/components/admin/InscritosAdmin';
import { rolEn, type Acceso } from '@/lib/ie-datos';

function Contenido({ acceso }: { acceso: Acceso }) {
  const id = useSearchParams().get('id');
  const rol = rolEn(acceso, id);
  if (id && !rol) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        No tienes acceso a este evento. <Link href="/admin" className="font-semibold underline">Volver a mis eventos</Link>
      </div>
    );
  }
  return <InscritosAdmin key={id || 'x'} eventoId={id} rol={rol ?? 'juez'} />;
}

export default function Pagina() {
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
