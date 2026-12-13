'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import InscritosAdmin from '@/components/admin/InscritosAdmin';
import type { Rol } from '@/lib/ie-datos';

function Contenido({ rol }: { rol: Rol }) {
  const id = useSearchParams().get('id');
  return <InscritosAdmin key={id || 'x'} eventoId={id} rol={rol} />;
}

export default function InscritosPage() {
  return (
    <AdminShell soloAdmin={false}>
      {(rol) => (
        <Suspense fallback={<p className="mt-10 text-center text-sm text-slate-500">Cargando...</p>}>
          <Contenido rol={rol} />
        </Suspense>
      )}
    </AdminShell>
  );
}
