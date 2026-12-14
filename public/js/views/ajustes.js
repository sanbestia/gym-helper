// Ajustes (docs/design/screens.md): sync, account, the Músculos limit and the export.
import { $, fill, h, openDialog, submitButton } from '../dom.js';
import { localDay, parseNum, syncDetail, syncText } from '../format.js';
import { LANGUAGES, t } from '../i18n.js';

export const DEFAULT_LOW_SETS = 6;   // Schoenfeld 2017, see docs/design/screens.md
// Where Nueva sesión shows its progress bar (owner's idea of 2026-12-12, docs/design/screens.md).
export const PROGRESS_BAR_MODES = ['fixed', 'top', 'off'];
export const DEFAULT_PROGRESS_BAR = 'fixed';
const LOGOUT_URL = '/cdn-cgi/access/logout';
export const LOGIN_URL = '/?entrar';        // the service worker sends this one to the network, so Access can ask

export function renderAjustes(root, app) {
  const limitInput = h('input', { id: 'low-sets', inputmode: 'numeric', value: String(app.lowSets()), autocomplete: 'off' });
  const limitError = h('p', { class: 'form-error', role: 'alert' });

  const saveLimit = async () => {
    const value = parseNum(limitInput.value);
    if (!Number.isInteger(value) || value < 1 || value > 50) {
      limitError.textContent = t('aj.badLimit');
      return;
    }
    limitError.textContent = '';
    await app.saveRecords('settings', [{ id: 'muscles', deleted: false, lowSets: value }]);
    limitInput.value = String(value);
  };
  limitInput.onchange = saveLimit;

  fill(root,
    h('div', { id: 'ajustes-sync' }, syncPart(app)),
    h('h2', {}, t('aj.language')),
    languageChoices(app),
    h('h2', {}, t('aj.musclesWarnings')),
    h('div', { class: 'field' },
      h('label', { for: 'low-sets' }, t('aj.limitLabel')),
      limitInput, limitError),
    h('p', { class: 'muted' }, t('aj.zeroIsNone')),
    h('h2', {}, t('aj.progressBar')),
    progressBarChoices(app),
    h('h2', {}, t('aj.account')),
    h('p', { id: 'ajustes-account' }, accountText(app)),
    h('p', { class: 'muted' }, t('aj.dataSynced')),
    h('button', { class: 'btn wide', type: 'button', onclick: () => logOut(app) }, t('aj.logOut')),
    h('h2', {}, t('aj.data')),
    h('button', { class: 'btn wide', type: 'button', onclick: () => exportJson(app) }, t('aj.export')),
  );
}

// Each language name is in its own language, so a person who does not read the current one finds theirs.
function languageChoices(app) {
  const current = app.languageChoice();
  return h('fieldset', { class: 'choices' },
    h('legend', {}, t('aj.languageLegend')),
    LANGUAGES.map(([lang, name]) => h('label', { class: 'check', lang },
      h('input', { type: 'radio', name: 'language', value: lang, checked: lang === current, onchange: () => app.chooseLanguage(lang) }),
      ` ${name}`)));
}

function progressBarChoices(app) {
  const current = app.progressBarMode();
  const save = (mode) => app.saveRecords('settings', [{ id: 'progress-bar', deleted: false, mode }]);
  return h('fieldset', { class: 'choices' },
    h('legend', {}, t('aj.progressLegend')),
    PROGRESS_BAR_MODES.map((mode) => h('label', { class: 'check' },
      h('input', { type: 'radio', name: 'progress-bar', value: mode, checked: mode === current, onchange: () => save(mode) }),
      ` ${t(`aj.progress.${mode}`)}`)));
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
        ? h('a', { class: 'btn primary', href: LOGIN_URL }, t('aj.loginAgain'))
        : h('button', { class: 'btn primary', type: 'button', disabled: status.state === 'syncing', onclick: () => app.syncer.now() }, t('aj.syncNow'))),
  ];
}

const accountText = (app) => (app.owner?.email ? t('aj.loggedInAs', app.owner.email) : t('aj.notConnected'));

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
  const warning = pending ? t('aj.logOutPending', pending) : t('aj.logOutText');
  const answer = await openDialog(t('aj.logOutQ'), [
    h('p', { class: 'muted' }, warning),
    h('div', { class: 'row-actions' }, submitButton('yes', t('aj.logOut'), 'btn danger'), submitButton('no', t('cancel'))),
  ]);
  if (answer !== 'yes') return;
  await app.forgetDevice();
  location.assign(LOGOUT_URL);
}
