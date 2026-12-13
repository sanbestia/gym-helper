// Small DOM helpers. Text goes in with textContent only, never as HTML.

export const $ = (selector, root = document) => root.querySelector(selector);

const SVG_NS = 'http://www.w3.org/2000/svg';

// h('button', { class: 'btn', onclick, aria: { pressed: true }, data: { i: 2 } }, 'Text', child)
export const h = (tag, attrs = {}, ...children) => build(document.createElement(tag), attrs, children);

// The same for SVG elements: svg('path', { d: 'M0 0 L10 10' }).
export const svg = (tag, attrs = {}, ...children) => build(document.createElementNS(SVG_NS, tag), attrs, children);

function build(el, attrs, children) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (key === 'class') el.setAttribute('class', value);   // an SVG element has no settable className
    else if (key === 'aria') for (const [k, v] of Object.entries(value)) el.setAttribute(`aria-${k}`, String(v));
    else if (key === 'data') Object.assign(el.dataset, value);
    else if (key === 'style') for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  el.append(...nodes(children));
  return el;
}

// Replace the content of `el`. Like h(), it takes nested lists and skips null, false and ''.
export function fill(el, ...children) {
  el.replaceChildren(...nodes(children));
}

const nodes = (children) => children.flat(Infinity).filter((c) => c != null && c !== false && c !== '');

export function announce(text) {
  const live = $('#live');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}

// A short message at the bottom, with an optional action such as "Deshacer".
export function toast(text, action) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, text));
  if (action) t.append(h('button', { class: 'toast-btn', type: 'button', onclick: () => { t.remove(); action.run(); } }, action.label));
  document.body.append(t);
  setTimeout(() => t.remove(), action ? 6000 : 3200);
}

// Open the shared <dialog> with `body` (fields and submit buttons with a value), and resolve with
// the value of the button that closed it ('' for Escape). `check(value)` can keep it open: it
// returns an error text, or '' when the form is fine.
export function openDialog(title, body, { check } = {}) {
  const dlg = $('#dlg'), form = $('form', dlg), error = h('p', { class: 'form-error', role: 'alert' });
  $('h2', dlg).textContent = title;
  fill($('.dlg-body', dlg), body, error);
  const onSubmit = (e) => {
    const problem = check ? check(e.submitter?.value ?? '') : '';
    if (problem) { e.preventDefault(); error.textContent = problem; }
  };
  form.addEventListener('submit', onSubmit);
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => dlg.addEventListener('close', () => {
    form.removeEventListener('submit', onSubmit);
    resolve(dlg.returnValue);
  }, { once: true }));
}

export const submitButton = (value, label, cls = 'btn') => h('button', { class: cls, type: 'submit', value }, label);
