-- ============================================================
-- TABLA: app_events  (eventos del cronograma y estado de las tareas)
-- Ejecutar en Supabase → SQL Editor, en el proyecto del DASHBOARD.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.app_events (
  id          TEXT NOT NULL,          -- p. ej. ev_..., truface_2026-12-02
  leader_id   UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  date        DATE NOT NULL,
  start_time  TEXT NOT NULL,
  end_time    TEXT NOT NULL,
  type        TEXT NOT NULL,          -- 'manual' | 'truface' | 'tips'
  status      TEXT NOT NULL DEFAULT 'pending',
  priority    TEXT NOT NULL DEFAULT 'medium',
  description TEXT,
  PRIMARY KEY (leader_id, id)
);

ALTER TABLE public.app_events ENABLE ROW LEVEL SECURITY;

-- Cada líder solo ve y modifica sus propios eventos
DROP POLICY IF EXISTS "leader_manages_own_events" ON public.app_events;
CREATE POLICY "leader_manages_own_events" ON public.app_events
  FOR ALL TO authenticated
  USING (leader_id = auth.uid())
  WITH CHECK (leader_id = auth.uid());
