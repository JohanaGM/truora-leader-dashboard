/** Analistas del equipo (mismos que las menciones de la pestaña Avisos). */
export interface Analyst {
  handle: string;     // mención de Telegram
  name: string;       // nombre para mostrar
  aliases?: string[]; // otras formas en que aparece escrito el nombre
}

export const ANALYSTS: Analyst[] = [
  { handle: '@MariAlejandra_Murcia', name: 'María Alejandra Murcia', aliases: ['Mari Alejandra Murcia', 'Alejandra Murcia'] },
  { handle: '@cynthiaracas', name: 'Cynthia Ramos', aliases: ['Cynthia Racas'] },
  { handle: '@JMiroslawaEstrada', name: 'Miroslawa Estrada' },
  { handle: '@Karenjuliethh', name: 'Karen Gutierrez', aliases: ['Karen Julieth'] },
  { handle: '@GrisellQuiroz', name: 'Grisell Quiroz' },
  { handle: '@JohaGMora', name: 'Johana Galindo', aliases: ['Johana Mora', 'Joha Mora'] },
  { handle: '@majovelasquez', name: 'Majo Velasquez', aliases: ['María José Velasquez'] },
  { handle: '@Erikcastro23', name: 'Erik Castro', aliases: ['Erick Castro'] },
  { handle: '@ValentinaMesaB', name: 'Valentina Mesa' },
  { handle: '@CristianMRojas', name: 'Cristian Rojas', aliases: ['Christian Rojas'] }
];

/** Sin tildes, mayúsculas, signos ni letras repetidas ("Grisell" y "Grisel" quedan iguales). */
const nameKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').replace(/(.)\1+/g, '$1').trim();

const compact = (s: string) => nameKey(s).replace(/ /g, '');

/**
 * Convierte una mención o un nombre completo en la mención del analista.
 * Acepta nombres o apellidos adicionales ("Ana Grisel Quiroz" → @GrisellQuiroz).
 * Devuelve null si no coincide con nadie o si coincide con más de una persona.
 */
export function handleFromName(value: string): string | null {
  const key = compact(value);
  if (!key) return null;

  const byHandle = ANALYSTS.find(a => compact(a.handle) === key);
  if (byHandle) return byHandle.handle;

  const words = new Set(nameKey(value).split(' '));
  const matches = ANALYSTS.filter(a =>
    [a.name, ...(a.aliases ?? [])].some(alias => nameKey(alias).split(' ').every(word => words.has(word))));
  return matches.length === 1 ? matches[0].handle : null;
}

/** Mención del analista si se reconoce; si no, el texto tal cual. */
export function resolveAnalyst(value: string): string {
  return handleFromName(value) ?? value.trim();
}

/** Nombre para mostrar de una mención o un nombre. Si no es conocido, devuelve el texto tal cual. */
export function analystLabel(value: string): string {
  const handle = handleFromName(value);
  return ANALYSTS.find(a => a.handle === handle)?.name ?? value;
}
