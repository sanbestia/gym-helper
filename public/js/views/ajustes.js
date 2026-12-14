// Ajustes (docs/design/screens.md): sync, account, the Músculos limit and the export.
import { $, fill, h, openDialog, submitButton } from '../dom.js';
import { localDay, parseNum, plural, syncDetail, syncText } from '../format.js';

export const DEFAULT_LOW_SETS = 6;   // Schoenfeld 2017, see docs/design/screens.md
// Where Nueva sesión shows its progress bar (owner's idea of 2026-12-12, docs/design/screens.md).
export const PROGRESS_BAR_MODES = [
  ['fixed', 'Fija arriba: siempre visible'],
  ['top', 'Solo al principio de la sesión'],
  ['off', 'No mostrar'],
];
export const DEFAULT_PROGRESS_BAR = 'fixed';
const LOGOUT_URL = '/cdn-cgi/access/logout';
const LOGIN_URL = '/?entrar';        // the service worker sends this one to the network, so Access can ask

export function renderAjustes(root, app) {
  const limitInput = h('input', { id: 'low-sets', inputmode: 'numeric', value: String(app.lowSets()), autocomplete: 'off' });
  const limitError = h('p', { class: 'form-error', role: 'alert' });

  const saveLimit = async () => {
    const value = parseNum(limitInput.value);
    if (!Number.isInteger(value) || value < 1 || value > 50) {
      limitError.textContent = 'Poné un número entero entre 1 y 50.';
      return;
    }
    limitError.textContent = '';
    await app.saveRecords('settings', [{ id: 'muscles', deleted: false, lowSets: value }]);
    limitInput.value = String(value);
  };
  limitInput.onchange = saveLimit;

  fill(root,
    h('div', { id: 'ajustes-sync' }, syncPart(app)),
    h('h2', {}, 'Avisos en Músculos'),
    h('div', { class: 'field' },
      h('label', { for: 'low-sets' }, 'Marcar «Poco» con menos de estas series por rotación'),
      limitInput, limitError),
    h('p', { class: 'muted' }, 'Un músculo con 0 series siempre se marca «Sin trabajo».'),
    h('h2', {}, 'Barra de progreso'),
    progressBarChoices(app),
    h('h2', {}, 'Cuenta'),
    h('p', { id: 'ajustes-account' }, accountText(app)),
    h('p', { class: 'muted' }, 'Tus datos se guardan en tu cuenta y se sincronizan entre el celular y la computadora.'),
    h('button', { class: 'btn wide', type: 'button', onclick: () => logOut(app) }, 'Cerrar sesión'),
    h('h2', {}, 'Datos'),
    h('button', { class: 'btn wide', type: 'button', onclick: () => exportJson(app) }, 'Exportar todo (JSON)'),
  );
}

function progressBarChoices(app) {
  const current = app.progressBarMode();
  const save = (mode) => app.saveRecords('settings', [{ id: 'progress-bar', deleted: false, mode }]);
  return h('fieldset', { class: 'choices' },
    h('legend', {}, 'En Nueva sesión, la barra que cuenta las series hechas'),
    PROGRESS_BAR_MODES.map(([mode, text]) => h('label', { class: 'check' },
      h('input', { type: 'radio', name: 'progress-bar', value: mode, checked: mode === current, onchange: () => save(mode) }),
      ` ${text}`)));
}

// A sync status changes only these parts. Ajustes is not drawn again, so a field being typed in
// keeps its focus and its text (a new draw used to save a half-typed limit).
export function showSyncInAjustes(app) {
  const part = $('#ajustes-sync');
  if (!part) return;
  fill(part, syncPart(app));
  $('#ajustes-account').textContent = accountText(app);
}

function syncPart(app) {
  const status = app.syncer.status;
  const detail = syncDetail(status);
  const problem = ['expired', 'other-account', 'error'].includes(status.state);
  return [
    h('div', { class: problem ? 'status err' : 'status', role: 'status' },
      h('p', { class: problem ? 'err-t' : null }, syncText(status)),
      detail && h('p', { class: 'muted' }, detail)),
    h('div', { class: 'row-actions' },
      status.state === 'expired'
        ? h('a', { class: 'btn primary', href: LOGIN_URL }, 'Volver a entrar')
        : h('button', { class: 'btn primary', type: 'button', disabled: status.state === 'syncing', onclick: () => app.syncer.now() }, 'Sincronizar ahora')),
  ];
}

const accountText = (app) => (app.owner?.email ? `Entraste como ${app.owner.email}.` : 'Todavía no te conectaste con el servidor.');

function exportJson(app) {
  const { exercises, routines, sessions, settings } = app.data;
  const file = new Blob([JSON.stringify({ exercises, routines, sessions, settings }, null, 1)], { type: 'application/json' });
  const link = h('a', { href: URL.createObjectURL(file), download: `gym-helper-${localDay()}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

// Logging out deletes the device copy, so the next person on this device starts empty.
async function logOut(app) {
  const pending = app.syncer.status.pending;
  const warning = pending
    ? `Hay ${plural(pending, 'cambio', 'cambios')} sin subir, y se pierden. Si podés, sincronizá antes.`
    : 'Se borran los datos de este dispositivo. Tus datos siguen en el servidor y vuelven cuando entres.';
  const answer = await openDialog('¿Cerrar sesión?', [
    h('p', { class: 'muted' }, warning),
    h('div', { class: 'row-actions' }, submitButton('yes', 'Cerrar sesión', 'btn danger'), submitButton('no', 'Cancelar')),
  ]);
  if (answer !== 'yes') return;
  await app.forgetDevice();
  location.assign(LOGOUT_URL);
}
