-- Activa la busqueda por cedula en "Mi inscripcion".
-- Ejecutar UNA vez en Supabase > SQL Editor. Es seguro repetirlo.

drop function if exists public.ie_mis_inscripciones(text, date);

create or replace function public.ie_mis_inscripciones(p_cedula text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.creado), '[]'::jsonb) from (
    select i.creado_en as creado, jsonb_build_object(
      'codigo', i.codigo_inscripcion, 'evento', e.nombre, 'lugar', e.lugar,
      'fecha_inicio', e.fecha_inicio, 'fecha_fin', e.fecha_fin,
      'modalidad', i.modalidad, 'categoria', i.categoria,
      'nombre', i.nombre, 'primer_apellido', i.primer_apellido,
      'estado_pago', i.estado_pago, 'metodo_pago', i.metodo_pago, 'monto', i.monto, 'dorsal', i.dorsal,
      'checkins', coalesce((select jsonb_agg(c.dia) from public.ie_checkins c where c.inscripcion_id = i.id), '[]'::jsonb)
    ) as j
    from public.ie_inscripciones i join public.ie_eventos e on e.id = i.evento_id
    where e.publicado
      and length(regexp_replace(coalesce(p_cedula, ''), '[^A-Za-z0-9]', '', 'g')) >= 5
      and upper(regexp_replace(i.numero_identificacion, '[^A-Za-z0-9]', '', 'g')) = upper(regexp_replace(p_cedula, '[^A-Za-z0-9]', '', 'g'))
    order by i.creado_en desc
    limit 20
  ) x
$$;

revoke all on function public.ie_mis_inscripciones(text) from public;
grant execute on function public.ie_mis_inscripciones(text) to anon, authenticated;

-- Para que la API reconozca la funcion nueva de inmediato
notify pgrst, 'reload schema';
