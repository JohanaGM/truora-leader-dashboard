const monthName = (d: Date) => d.toLocaleDateString('es-CO', { month: 'long' });

/** "a", "a y b", "a, b y c" */
const joinList = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;

/** Fechas en texto: "28 y 30 de noviembre" o "30 de noviembre y 1 de diciembre". */
export function formatReviewDates(dates: Date[]): string {
  const months: { month: string; days: number[] }[] = [];
  for (const date of [...dates].sort((a, b) => a.getTime() - b.getTime())) {
    const month = monthName(date);
    const last = months[months.length - 1];
    if (last?.month === month) last.days.push(date.getDate());
    else months.push({ month, days: [date.getDate()] });
  }
  return joinList(months.map(m => `${joinList(m.days.map(String))} de ${m.month}`));
}
