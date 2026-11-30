-- ============================================================
-- Permite al dashboard leer los turnos de un líder.
-- Ejecutar en Supabase → SQL Editor, en el proyecto "Chat AI tips".
-- No modifica datos ni abre la tabla calendario_turnos.
-- ============================================================

-- Devuelve solo fecha y tarea de los turnos de un correo (últimos 6 meses y futuros).
CREATE OR REPLACE FUNCTION public.turnos_del_lider(p_correo TEXT)
RETURNS TABLE (fecha DATE, tarea TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.fecha::date, t.tarea::text
  FROM calendario_turnos t
  WHERE lower(trim(t.correo)) = lower(trim(p_correo))
    AND t.fecha >= current_date - interval '6 months'
  ORDER BY t.fecha;
$$;

GRANT EXECUTE ON FUNCTION public.turnos_del_lider(TEXT) TO anon, authenticated;

-- Las funciones que escriben turnos no deben poder llamarse con la clave pública.
-- El SQL Editor y los triggers siguen funcionando igual.
DO $$
BEGIN
  IF to_regprocedure('public._insert_flex(text, jsonb)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public._insert_flex(TEXT, JSONB) FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.generar_turnos(text, text, text, text, date)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.generar_turnos(TEXT, TEXT, TEXT, TEXT, DATE) FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- Avisa a la API de Supabase que hay una función nueva
NOTIFY pgrst, 'reload schema';
