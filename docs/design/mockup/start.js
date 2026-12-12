// The plan and the history are personal, so git ignores data.local.js and history.local.js.
// With them, start the mockup. Without them, show why it is empty instead.
if (typeof DATA === 'undefined') {
  document.querySelector('#mock-note').textContent =
    'Maqueta sin datos: el plan y el historial son personales y no están en el repositorio (faltan data.local.js y history.local.js).';
  document.querySelectorAll('.mock label, .mock select, .app').forEach((el) => { el.hidden = true; });
} else {
  const app = document.createElement('script');
  app.src = 'app.js';
  document.head.append(app);
}
