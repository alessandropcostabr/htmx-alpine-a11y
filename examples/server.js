'use strict';

// Demo server for the htmx-alpine-a11y skill.
// Node.js standard library only, in-memory data, binds to 127.0.0.1.
// Not production code: there is no CSRF protection, auth, rate limiting or persistence.
//
//   node examples/server.js            -> http://127.0.0.1:8080
//   PORT=0 node examples/server.js     -> random free port (used by keyboard-test.js)
//   HTMX=4 node examples/server.js     -> same page on htmx 4.x (default: 2)

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = parsePort(process.env.PORT, 8080);
const MAX_BODY_BYTES = 10 * 1024;
const SEARCH_DELAY_MS = 400; // long enough to see the loading indicator

// Pinned versions + Subresource Integrity. The markup differs only where htmx 4 renamed or
// changed something; the event listeners in demo.html register both names.
const HTMX_VERSIONS = {
  2: {
    src: 'https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js',
    integrity: 'sha384-2OatzQy1H+Zd/IIrjr1TcuDGqLXeHhbooAyJY1KdQMKnr4LZ22k31GBLdYKHmVjg',
    // - 422 is swapped (validation errors), other 4xx/5xx are not.
    // - historyRestoreAsHxRequest=false: a history cache miss must get the full page.
    // - reportValidityOfForms=true: show native validation messages like a normal submit.
    config: {
      responseHandling: [
        { code: '204', swap: false },
        { code: '[23]..', swap: true },
        { code: '422', swap: true },
        { code: '[45]..', swap: false, error: true },
        { code: '...', swap: true }
      ],
      historyRestoreAsHxRequest: false,
      reportValidityOfForms: true
    },
    disableAttr: 'hx-disabled-elt'
  },
  4: {
    src: 'https://cdn.jsdelivr.net/npm/htmx.org@4.0.2/dist/htmx.min.js',
    integrity: 'sha384-6NzMyCdh08UZ4b4M17SJJKQLdDijx4z2IqqKLKD0Q/PzCFQLpFuk3konY0WgqbTy',
    // 4.x swaps every status except 204/304. Keep content in place on server failures; 422 still swaps.
    config: { noSwap: [204, 304, '5xx'] },
    disableAttr: 'hx-disable'
  }
};
const HTMX_MAJOR = process.env.HTMX || '2';
if (!Object.hasOwn(HTMX_VERSIONS, HTMX_MAJOR)) throw new Error(`Invalid HTMX: ${HTMX_MAJOR} (use 2 or 4)`);
const HTMX = HTMX_VERSIONS[HTMX_MAJOR];

const TEMPLATE = fs.readFileSync(path.join(__dirname, 'demo.html'), 'utf8');
const SITE_TITLE = 'htmx + Alpine accessibility demo';

function parsePort(raw, def) {
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error(`Invalid PORT: ${raw}`);
  return n;
}

// ---------------------------------------------------------------------------
// In-memory data (resets on restart)
// ---------------------------------------------------------------------------

const contacts = [
  { id: 1, name: 'Ada Example', email: 'ada@example.com' },
  { id: 2, name: 'Grace Sample', email: 'grace@example.org' }
];
let nextContactId = 3;

const tasks = [
  { id: 1, title: 'Write release notes' },
  { id: 2, title: 'Review pull request' },
  { id: 3, title: 'Update dependencies' }
];

const orders = [
  { id: 'A-1001', customer: 'Ada Example', status: 'Shipped' },
  { id: 'A-1002', customer: 'Grace Sample', status: 'Processing' },
  { id: 'A-1003', customer: 'Alan Placeholder', status: 'Delivered' },
  { id: 'A-1004', customer: 'Ada Example', status: 'Cancelled' },
  { id: 'A-1005', customer: 'Linus Demo', status: 'Processing' }
];

const ACTIONS = {
  duplicate: 'Order A-1001 duplicated as a draft.',
  archive: 'Order A-1001 archived.',
  export: 'Order A-1001 exported as CSV.'
};

const PAGES = {
  overview: { label: 'Overview', body: 'Three open orders need attention this week.' },
  reports: { label: 'Reports', body: 'Monthly report: 42 orders, 3 returns, 1 dispute.' }
};

// ---------------------------------------------------------------------------
// HTML helpers
// ---------------------------------------------------------------------------

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

// Toasts are appended to the #toasts live region that already exists in the page.
// Alpine initializes x-data on this swapped-in markup by itself (MutationObserver),
// no Alpine.initTree() call needed.
function toast(message) {
  return `<div id="toasts" hx-swap-oob="beforeend">` +
    `<div class="toast" x-data="toast(8000)" @mouseenter="pause()" @mouseleave="resume()" @focusin="pause()" @focusout="resume()">` +
    `<p>${esc(message)}</p>` +
    `<button type="button" class="toast-close" @click="dismiss()">Dismiss</button>` +
    `</div></div>`;
}

const CONTACT_FIELDS = [
  { name: 'name', label: 'Name', type: 'text', autocomplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', autocomplete: 'email', hint: 'Used only for order updates.' }
];

function validateContact(values) {
  const errors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  if (name.length < 2 || name.length > 80) {
    errors.name = 'Enter a name between 2 and 80 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter an email address like name@example.com.';
  } else if (contacts.some((c) => c.email.toLowerCase() === email.toLowerCase())) {
    errors.email = 'This email is already in your contacts. Use a different one.';
  }
  return errors;
}

function contactForm(values, errors) {
  const errorKeys = CONTACT_FIELDS.map((f) => f.name).filter((k) => errors[k]);
  let summary = '';
  if (errorKeys.length) {
    // tabindex="-1" + autofocus: htmx focuses [autofocus] in swapped content (2.x and 4.x),
    // and the browser does the same on a full page load (no-JS path).
    summary = `<div id="contact-error-summary" class="error-summary" tabindex="-1" autofocus aria-labelledby="contact-error-summary-title">` +
      `<h3 id="contact-error-summary-title">There ${errorKeys.length === 1 ? 'is 1 problem' : `are ${errorKeys.length} problems`} with this form</h3>` +
      `<ul>${errorKeys.map((k) => `<li><a href="#contact-${k}">${esc(errors[k])}</a></li>`).join('')}</ul>` +
      `</div>`;
  }
  const fields = CONTACT_FIELDS.map((f) => {
    const id = `contact-${f.name}`;
    const describedBy = [];
    let extra = '';
    if (f.hint) {
      describedBy.push(`${id}-hint`);
      extra += `<p id="${id}-hint" class="hint">${esc(f.hint)}</p>`;
    }
    if (errors[f.name]) {
      describedBy.push(`${id}-error`);
      extra += `<p id="${id}-error" class="field-error"><span class="visually-hidden">Error: </span>${esc(errors[f.name])}</p>`;
    }
    return `<div class="field">` +
      `<label for="${id}">${esc(f.label)}</label>${extra}` +
      `<input id="${id}" name="${f.name}" type="${f.type}" autocomplete="${f.autocomplete}" value="${esc(values[f.name] || '')}"` +
      `${errors[f.name] ? ' aria-invalid="true"' : ''}` +
      `${describedBy.length ? ` aria-describedby="${describedBy.join(' ')}"` : ''}>` +
      `</div>`;
  }).join('');
  // novalidate: the demo wants to exercise the server-side 422 path. In a real form keep
  // native constraints (required, type=email) and enable htmx reportValidityOfForms.
  return `<form id="contact-form" action="/contacts" method="post" novalidate` +
    ` hx-post="/contacts" hx-target="this" hx-swap="outerHTML" hx-sync="this:drop" hx-indicator="#contact-indicator">` +
    `${summary}${fields}` +
    `<div class="actions"><button id="contact-submit" type="submit" class="btn-primary">Add contact</button>` +
    `<span id="contact-indicator" class="htmx-indicator">Saving...</span></div>` +
    `</form>`;
}

function contactList() {
  const items = contacts.map((c) => `<li><span>${esc(c.name)}</span> ` +
    `<button type="button" class="btn-secondary" hx-get="/contacts/${c.id}" hx-target="#dialog-body" hx-swap="innerHTML">` +
    `Details<span class="visually-hidden"> for ${esc(c.name)}</span></button></li>`).join('');
  return `<ul id="contact-list" class="plain-list">${items}</ul>`;
}

function contactDetails(c) {
  // Initial focus on the title (APG: content with structure -> focus a static element at the top).
  return `<h2 id="dialog-title" tabindex="-1" autofocus>${esc(c.name)}</h2>` +
    `<dl><dt>Email</dt><dd><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></dd>` +
    `<dt>Contact ID</dt><dd>${c.id}</dd></dl>` +
    `<form method="dialog" class="actions"><button type="submit" class="btn-primary">Close</button></form>`;
}

// focusIndex: which task's delete button gets autofocus after a deletion
// (-1 = none, Infinity = the empty-state message).
function taskList(focusIndex) {
  if (!tasks.length) {
    return `<p id="tasks-empty" tabindex="-1"${focusIndex === Infinity ? ' autofocus' : ''}>No tasks left. Nice work.</p>`;
  }
  const items = tasks.map((t, i) => `<li id="task-${t.id}">` +
    `<span>${esc(t.title)}</span>` +
    // The deleted <li> takes the focused button with it, so the response says where focus goes next.
    `<form action="/tasks/${t.id}/delete" method="post" hx-post="/tasks/${t.id}/delete" hx-target="#tasks" hx-swap="innerHTML" ${HTMX.disableAttr}="find button">` +
    `<button type="submit" class="btn-secondary" id="task-${t.id}-delete"${i === focusIndex ? ' autofocus' : ''}>` +
    `Delete<span class="visually-hidden"> ${esc(t.title)}</span></button></form></li>`).join('');
  return `<ul class="plain-list">${items}</ul>`;
}

function searchOrders(q) {
  const needle = q.trim().toLowerCase();
  return orders.filter((o) => !needle ||
    o.id.toLowerCase().includes(needle) ||
    o.customer.toLowerCase().includes(needle) ||
    o.status.toLowerCase().includes(needle));
}

function orderResults(found) {
  if (!found.length) return '<p>No orders match. Try a customer name, an order number or a status.</p>';
  return `<ul class="plain-list">${found.map((o) => `<li><strong>${esc(o.id)}</strong> ${esc(o.customer)} <span class="badge">${esc(o.status)}</span></li>`).join('')}</ul>`;
}

function orderStatus(q, found) {
  return q.trim() ? `${plural(found.length, 'order', 'orders')} found for "${q.trim()}".` : `${plural(found.length, 'order', 'orders')} in total.`;
}

function orderSearchForm(q) {
  return `<form id="order-search" role="search" action="/orders" method="get"` +
    ` hx-get="/orders" hx-target="#order-results" hx-swap="innerHTML" hx-trigger="submit, input delay:400ms"` +
    ` hx-sync="this:replace" hx-indicator="#order-indicator">` +
    `<div class="field"><label for="order-q">Search orders</label>` +
    `<p id="order-q-hint" class="hint">Results update as you type.</p>` +
    `<input id="order-q" name="q" type="search" autocomplete="off" aria-describedby="order-q-hint" value="${esc(q)}"></div>` +
    `<div class="actions"><button type="submit" class="btn-primary">Search</button>` +
    `<span id="order-indicator" class="htmx-indicator">Searching...</span></div>` +
    `</form>`;
}

function pageRegion(name, focusHeading) {
  const page = PAGES[name];
  const links = Object.keys(PAGES).map((key) => `<li><a href="/pages/${key}" hx-get="/pages/${key}"` +
    ` hx-target="#page-region" hx-swap="outerHTML transition:true" hx-push-url="true"` +
    `${key === name ? ' aria-current="page"' : ''}>${esc(PAGES[key].label)}</a></li>`).join('');
  // autofocus only on htmx navigations: on a full page load the browser would also honor it
  // and skip the user past the page header.
  return `<section id="page-region" class="card" aria-labelledby="page-heading">` +
    `<nav aria-label="Demo pages"><ul class="inline-list">${links}</ul></nav>` +
    `<h2 id="page-heading" tabindex="-1"${focusHeading ? ' autofocus' : ''}>${esc(page.label)}</h2>` +
    `<p>${esc(page.body)}</p></section>`;
}

function renderPage(overrides) {
  const regions = Object.assign({
    title: SITE_TITLE,
    'htmx-config': `<meta name="htmx-config" content='${JSON.stringify(HTMX.config)}'>`,
    'htmx-script': `<script src="${HTMX.src}" integrity="${HTMX.integrity}" crossorigin="anonymous"></script>`,
    'contact-form': contactForm({}, {}),
    'contact-list': contactList(),
    tasks: taskList(-1),
    'order-search': orderSearchForm(''),
    'order-status': '',
    'order-results': orderResults(orders),
    page: pageRegion('overview', false)
  }, overrides);
  return TEMPLATE.replace(/<!-- region:([a-z0-9-]+) -->/g, (marker, name) => {
    if (!Object.hasOwn(regions, name)) throw new Error(`Unknown region in demo.html: ${name}`);
    return name === 'title' ? esc(regions.title) : regions[name];
  });
}

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    // Same URL answers with a fragment (htmx) or a full page (no JS / reload).
    Vary: 'HX-Request, HX-History-Restore-Request'
  }, headers));
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function readForm(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        // Stop buffering but keep draining, so the 413 response still reaches the client.
        req.removeAllListeners('data');
        req.resume();
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  // htmx 4 restores history by re-fetching the URL with HX-Request: true and swapping the result
  // into <body>, so a history request needs the full page, not the fragment.
  const isHx = req.headers['hx-request'] === 'true' && req.headers['hx-history-restore-request'] !== 'true';
  const { pathname } = url;
  let m;

  if (req.method === 'GET' && pathname === '/') {
    return send(res, 200, renderPage({}));
  }

  if (req.method === 'POST' && pathname === '/contacts') {
    const form = await readForm(req);
    const values = { name: form.get('name') || '', email: form.get('email') || '' };
    const errors = validateContact(values);
    if (Object.keys(errors).length) {
      // 422 + the re-rendered form. htmx 2.x needs responseHandling to swap it (see demo.html meta);
      // htmx 4.x swaps 4xx/5xx by default.
      if (isHx) return send(res, 422, contactForm(values, errors));
      return send(res, 422, renderPage({ title: `Error: ${SITE_TITLE}`, 'contact-form': contactForm(values, errors) }));
    }
    const contact = { id: nextContactId++, name: values.name.trim(), email: values.email.trim() };
    contacts.push(contact);
    if (!isHx) return redirect(res, '/#contacts-heading');
    const list = contactList().replace('<ul id="contact-list"', '<ul id="contact-list" hx-swap-oob="true"');
    return send(res, 200, contactForm({}, {}) + list + toast(`Contact ${contact.name} added.`));
  }

  if (req.method === 'GET' && (m = pathname.match(/^\/contacts\/(\d+)$/))) {
    const contact = contacts.find((c) => c.id === Number(m[1]));
    if (!contact) return send(res, 404, '<p>Contact not found.</p>');
    // The details dialog needs JS; without it, go back to the list.
    return isHx ? send(res, 200, contactDetails(contact)) : redirect(res, '/#contacts-heading');
  }

  if (req.method === 'POST' && (m = pathname.match(/^\/tasks\/(\d+)\/delete$/))) {
    const index = tasks.findIndex((t) => t.id === Number(m[1]));
    if (index === -1) return isHx ? send(res, 200, taskList(-1)) : redirect(res, '/#tasks-heading');
    const [removed] = tasks.splice(index, 1);
    if (!isHx) return redirect(res, '/#tasks-heading');
    // Next item takes the deleted one's place; if it was the last, the previous; if none, the empty state.
    const focusIndex = tasks.length ? Math.min(index, tasks.length - 1) : Infinity;
    return send(res, 200, taskList(focusIndex) + toast(`Task "${removed.title}" deleted.`));
  }

  if (req.method === 'GET' && pathname === '/orders') {
    const q = (url.searchParams.get('q') || '').slice(0, 100);
    const found = searchOrders(q);
    if (!isHx) {
      return send(res, 200, renderPage({ 'order-search': orderSearchForm(q), 'order-status': esc(orderStatus(q, found)), 'order-results': orderResults(found) }));
    }
    await sleep(SEARCH_DELAY_MS);
    // Lets the demo and the test exercise a server failure.
    if (q.trim() === 'fail') return send(res, 500, '<h1>Internal error page</h1>');
    // innerHTML OOB keeps the existing role=status element, so screen readers announce the new text.
    return send(res, 200, orderResults(found) + `<p id="search-status" hx-swap-oob="innerHTML">${esc(orderStatus(q, found))}</p>`);
  }

  if (req.method === 'POST' && (m = pathname.match(/^\/actions\/([a-z]+)$/)) && Object.hasOwn(ACTIONS, m[1])) {
    if (!isHx) return redirect(res, '/#actions-heading');
    return send(res, 200, toast(ACTIONS[m[1]]));
  }

  if (req.method === 'GET' && (m = pathname.match(/^\/pages\/([a-z]+)$/)) && Object.hasOwn(PAGES, m[1])) {
    const title = `${PAGES[m[1]].label} - ${SITE_TITLE}`;
    // A <title> in the fragment updates document.title (htmx 2.x and 4.x, unless ignoreTitle).
    if (isHx) return send(res, 200, `<title>${esc(title)}</title>${pageRegion(m[1], true)}`);
    return send(res, 200, renderPage({ title, page: pageRegion(m[1], false) }));
  }

  return send(res, 404, isHx ? '<p>Not found.</p>'
    : '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Not found</title><h1>Page not found</h1><p><a href="/">Back to the demo</a></p></html>');
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = err.status || 500;
    if (status === 500) process.stderr.write(`${err.stack}\n`);
    const message = status === 413 ? '<p>That request is too large.</p>' : '<p>Something went wrong on our side. Try again in a few seconds.</p>';
    if (!res.headersSent) send(res, status, message, { Connection: 'close' });
    else res.end();
  });
});

server.listen(PORT, HOST, () => {
  const { port } = server.address();
  process.stdout.write(`htmx-alpine-a11y demo listening on http://${HOST}:${port}\n`);
});
