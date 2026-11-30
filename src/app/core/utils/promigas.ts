import { handleFromName } from '../constants/analysts';

/** Nombre único de la tarea en avisos, cronograma y notificaciones. */
export const ACC_ID_TITLE = 'Descarga y asignación de ACC ID';
export const ACC_ID_COLOR = '#0d9488';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "ACC ID", "acc-id", "acc_id"… */
const mentionsAccId = (text: string) => /\bacc[\s_-]*id\b/.test(plain(text));

/** Evento creado en Cronograma como "Descarga y asignacion de acc id". */
export function isAccIdEventTitle(title: string): boolean {
  return mentionsAccId(title);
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
