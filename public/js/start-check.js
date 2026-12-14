// If the app has not drawn its first screen after START_LIMIT_MS, say so and offer a reload
// (UX audit U3). This file imports nothing, so it still runs when app.js or one of its
// modules fails to load. For the same reason its two texts are here and not in js/lang/,
// and it picks the language of the browser: the app's own choice is in its storage.
const START_LIMIT_MS = 8000;
const TEXTS = {
  en: ['The app did not start. Reload it; if it still does not start, close the app and open it again.', 'Reload'],
  es: ['La app no arrancó. Recargala; si sigue igual, cerrá la app y abrila de nuevo.', 'Recargar'],
};

setTimeout(() => {
  if ('started' in document.documentElement.dataset) return;
  const [text, label] = navigator.language.startsWith('es') ? TEXTS.es : TEXTS.en;
  const box = document.createElement('div');
  box.className = 'empty';
  box.setAttribute('role', 'alert');
  const p = document.createElement('p');
  p.textContent = text;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn primary';
  button.textContent = label;
  button.addEventListener('click', () => location.reload());
  box.append(p, button);
  const screen = document.getElementById('v-nueva');
  screen.hidden = false;
  screen.replaceChildren(box);
}, START_LIMIT_MS);
