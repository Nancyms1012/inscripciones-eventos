import FormularioEvento from '@/components/FormularioEvento';

// Solo para la copia estatica de pruebas visuales; en produccion las rutas se resuelven en el servidor.
export function generateStaticParams() {
  return process.env.EXPORT_ESTATICO === '1' ? [{ slug: 'media-maraton-demo' }] : [];
}

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <FormularioEvento slug={slug} />;
}
