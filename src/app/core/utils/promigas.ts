import { handleFromName } from '../constants/analysts';

/** Proceso de la persona asignada en un aviso para revisar la data. */
export const ACC_ID_TITLE = 'Revisión de ACC ID';
/** Proceso del líder de la semana, creado a mano en el cronograma. */
export const ACC_ID_DOWNLOAD_TITLE = 'Descarga y asignación de ACC ID';
export const ACC_ID_COLOR = '#0d9488';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "ACC ID", "acc-id", "acc_id"… */
const mentionsAccId = (text: string) => /\bacc[\s_-]*id\b/.test(plain(text));

/** Evento creado en Cronograma como "Descarga y asignacion de acc id". */
export function isAccIdEventTitle(title: string): boolean {
  return mentionsAccId(title);
}

const MONTHS = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
/** "27 de noviembre", "28 y 30 de noviembre" o "27/11". */
const DATE_GROUP = `(?:\\d{1,2}(?:\\s*(?:,|y)\\s*\\d{1,2})*\\s+de\\s+(?:${MONTHS})|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)`;
const DATE_PHRASE = new RegExp(`\\b${DATE_GROUP}(?:\\s*(?:,|y)\\s*${DATE_GROUP})*`, 'i');

/** Fecha o fechas de la data que menciona un aviso, tal como se escribieron. */
export function reviewDatesIn(message: string): string | null {
  return message.match(DATE_PHRASE)?.[0] ?? null;
}

/**
 * Analistas a quienes un aviso les asigna ACC ID (Promigas).
 * El aviso debe hablar de una asignación ("se asignó…") y mencionar "ACC ID" o "Promigas".
 * Se toman los analistas marcados en el aviso; si no se marcó ninguno, las menciones del texto.
 */
export function accIdAssignees(message: string, recipients: string[]): string[] {
  const text = plain(message);
  if (!(mentionsAccId(text) || text.includes('promigas')) || !/\basign/.test(text)) return [];

  const selected = recipients.filter(r => r.startsWith('@'));
  const mentions = selected.length ? selected : message.match(/@\w+/g) ?? [];
  const handles = mentions.map(m => handleFromName(m)).filter((h): h is string => !!h);
  return [...new Set(handles)];
}
