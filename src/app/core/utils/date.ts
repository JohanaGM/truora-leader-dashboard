/** Fecha 'YYYY-MM-DD' en la hora local (toISOString() usa UTC y adelanta el día en las noches). */
export function toLocalDateStr(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}
