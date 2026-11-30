-- ============================================================
-- TABLA: promigas_tareas  (avance de cada "Descarga y asignación de ACC ID")
-- Ejecutar en Supabase → SQL Editor, en el proyecto del DASHBOARD.
-- Se puede ejecutar más de una vez sin perder datos.
-- La asignación sale del historial de avisos o de un evento del cronograma;
-- aquí solo se guarda el avance.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.promigas_tareas (
  history_id  TEXT   NOT NULL,        -- id del aviso en telegram_history, o del evento
  analyst     TEXT   NOT NULL,        -- mención, p. ej. @cynthiaracas
  status      TEXT   NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'in-progress', 'completed')),
  notified_at TIMESTAMPTZ,            -- cuándo se avisó al grupo
  updated_by  TEXT,
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (history_id, analyst)
);

-- Si la tabla se creó antes con id numérico, la actualiza para admitir eventos.
ALTER TABLE public.promigas_tareas ALTER COLUMN history_id TYPE TEXT;

ALTER TABLE public.promigas_tareas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "leaders_read_promigas" ON public.promigas_tareas;
CREATE POLICY "leaders_read_promigas" ON public.promigas_tareas
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "leaders_insert_promigas" ON public.promigas_tareas;
CREATE POLICY "leaders_insert_promigas" ON public.promigas_tareas
  FOR INSERT TO authenticated
  WITH CHECK (LOWER(updated_by) = LOWER(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "leaders_update_promigas" ON public.promigas_tareas;
CREATE POLICY "leaders_update_promigas" ON public.promigas_tareas
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (LOWER(updated_by) = LOWER(auth.jwt() ->> 'email'));

NOTIFY pgrst, 'reload schema';
