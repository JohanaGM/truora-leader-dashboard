-- ============================================================
-- Ejecutar en Supabase → SQL Editor, en el proyecto "Chat AI tips".
--   1) Agrega los festivos de Colombia de 2027.
--   2) Permite al dashboard saber quién es el líder de turno.
-- Se puede ejecutar más de una vez sin duplicar datos.
-- ============================================================

-- ── 1) Festivos 2027 ──
INSERT INTO public.festivos_co (fecha, nombre) VALUES
  ('2027-01-01','Año Nuevo'),
  ('2027-01-11','Reyes Magos'),
  ('2027-03-22','San José'),
  ('2027-03-25','Jueves Santo'),
  ('2027-03-26','Viernes Santo'),
  ('2027-05-01','Día del Trabajo'),
  ('2027-05-10','Ascensión del Señor'),
  ('2027-05-31','Corpus Christi'),
  ('2027-06-07','Sagrado Corazón'),
  ('2027-07-05','San Pedro y San Pablo'),
  ('2027-07-20','Independencia'),
  ('2027-08-07','Batalla de Boyacá'),
  ('2027-08-16','Asunción de la Virgen'),
  ('2027-10-18','Día de la Raza'),
  ('2027-11-01','Todos los Santos'),
  ('2027-11-15','Independencia de Cartagena'),
  ('2027-12-08','Inmaculada Concepción'),
  ('2027-12-25','Navidad')
ON CONFLICT (fecha) DO NOTHING;

-- ── 2) Líder de turno en una fecha ──
-- Es quien tiene el siguiente turno dentro de los 7 días a partir de esa fecha.
CREATE OR REPLACE FUNCTION public.lider_de_turno(p_fecha DATE)
RETURNS TABLE (lider TEXT, id_telegram TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.lider::text, t.id_telegram::text
  FROM calendario_turnos t
  WHERE t.fecha >= p_fecha AND t.fecha < p_fecha + 7
  ORDER BY t.fecha
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.lider_de_turno(DATE) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
