// The language of the screens (docs/design/index.md, "Languages"). English is the default and
// comes with the app; Spanish loads only when it is chosen, so the first screen stays small.
import en from './lang/en.js';

export const LANGUAGES = [['en', 'English'], ['es-AR', 'Español (Argentina)']];
export const DEFAULT_LANGUAGE = 'en';
const loaders = { en: async () => en, 'es-AR': async () => (await import('./lang/es-AR.js')).default };

let current = DEFAULT_LANGUAGE;
let table = en;

export const language = () => current;

// An unknown language falls back to the default.
export async function setLanguage(lang) {
  const next = lang in loaders ? lang : DEFAULT_LANGUAGE;
  table = await loaders[next]();
  current = next;
  if (globalThis.document) document.documentElement.lang = next;
}

// Every language table, for a search that must find a name in any language. Spanish loads here
// only if it was not chosen; the service worker keeps it, so this works offline.
export const allTables = () => Promise.all(Object.values(loaders).map((load) => load()));

// The text of `key` in the current language. A text with values is a function of them.
export function t(key, ...values) {
  const text = table[key];
  if (text === undefined) throw new Error(`No text for "${key}"`);
  return typeof text === 'function' ? text(...values) : text;
}
