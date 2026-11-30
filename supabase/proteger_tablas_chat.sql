-- ============================================================
-- Protege las tablas que hoy se pueden leer y modificar con la clave pública.
-- Ejecutar en Supabase → SQL Editor, en el proyecto "Chat AI tips".
-- Después, prueba el chat de IA del generador de tips.
-- ============================================================
ALTER TABLE public.documents          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.n8n_chat_histories ENABLE ROW LEVEL SECURITY;

-- SOLO si el chat deja de funcionar, ejecuta estas dos líneas para deshacer
-- (quita los "--" del inicio) y revisa qué clave usa la credencial de Supabase en n8n:
-- ALTER TABLE public.documents          DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.n8n_chat_histories DISABLE ROW LEVEL SECURITY;
