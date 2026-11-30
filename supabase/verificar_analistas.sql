-- Solo lectura: muestra cómo está escrito cada analista en los datos.
-- Ejecutar en Supabase → SQL Editor.
SELECT 'historial de tips' AS origen, sender_name AS nombre, sender_email AS correo, COUNT(*) AS registros
FROM telegram_history
WHERE origin = 'tip'
GROUP BY sender_name, sender_email
UNION ALL
SELECT 'asignación manual', analyst, NULL, COUNT(*)
FROM tip_analysts
GROUP BY analyst
UNION ALL
SELECT 'tabla leaders', full_name, email, 1
FROM leaders
ORDER BY nombre, origen;
