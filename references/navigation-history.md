# Navigation with `hx-push-url` / `hx-boost` (WCAG 2.4.2, 2.4.3, 4.1.3)

A real page load gives screen reader users three signals: the new `<title>` is read, focus resets
to the top of the document, and the reading position starts over. An htmx swap that changes the
URL gives **none** of them unless you add them back.

For every swap that behaves like navigation (`hx-push-url`, `hx-boost`, tab-like section
switches that push history):

1. **Update `<title>`** (2.4.2).
2. **Move focus** to the new main heading (`<h1 tabindex="-1">`, or the heading of the swapped
   region), or, if moving focus is not appropriate, **announce** the change via a status region.
3. **Update `aria-current="page"`** on the navigation link.
4. **Make the URL work on its own**: a direct load or reload of the pushed URL returns the full page.

## Title

Put a `<title>` in the fragment; htmx 2.x and 4.x copy it into `document.title` (unless
`ignoreTitle:true`).

```html
<!-- Response to hx-get="/pages/reports" -->
<title>Reports - Example App</title>
<main id="main">
  <h1 tabindex="-1" autofocus>Reports</h1>
  ...
</main>
```

## Focus

`autofocus` on the heading **in the fragment only** (requests with `HX-Request: true`); in a
full-page response the browser would honor it on load and skip the header. htmx focuses the first
`[autofocus]` of swapped content in both versions.

Client-side alternative, if the server cannot vary the markup:

```js
// htmx 2.x
document.addEventListener('htmx:pushedIntoHistory', () => {
  const h1 = document.querySelector('main h1');
  if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus(); }
});
// htmx 4.x
document.addEventListener('htmx:after:history:push', () => { /* same body */ });
```

Prefer focus over announcement for full page-like changes. Use announcement only for partial
updates where the user should stay where they are (filters, pagination of a list next to the
controls: announce "Page 2 of 5, 20 contacts" and keep focus on the control).

## Back and forward

- htmx 2.x restores a DOM snapshot from its history cache and fires `htmx:historyRestore` on
  `<body>`; focus the heading there.
- htmx 4.x re-fetches the page (`HX-History-Restore-Request: true`) and swaps it; it fires
  `htmx:before:history:restore` before the request. Treat the restore like a navigation: focus on
  `htmx:after:settle`, or render `autofocus` when the server sees `HX-History-Restore-Request`.

```js
function focusHeading() {
  const heading = document.querySelector('main h1');
  if (heading) heading.focus();
}
document.addEventListener('htmx:historyRestore', focusHeading);    // 2.x
document.addEventListener('htmx:before:history:restore', () => {   // 4.x
  document.addEventListener('htmx:after:settle', focusHeading, { once: true });
});
```

**Server config for htmx 2.x**: if the server returns fragments for `HX-Request: true`, set
`htmx.config.historyRestoreAsHxRequest = false`. Otherwise a history cache miss sends
`HX-Request: true`, receives a fragment, and replaces the whole body with it. Send
`Vary: HX-Request` on responses that differ by that header so caches do not mix them up.

**Server rule for htmx 4.x**: the history request carries `HX-Request: true` **and**
`HX-History-Restore-Request: true`, and its response replaces the `<body>` (or `[hx-history-elt]`).
A server that only checks `HX-Request` answers with the fragment, and Back leaves the user on a
page without header, navigation or landmarks:

```js
const wantsFragment = req.headers['hx-request'] === 'true'
  && req.headers['hx-history-restore-request'] !== 'true';
```

## `hx-boost`

`hx-boost` turns links and forms into AJAX requests that swap the `<body>`. It degrades well
(links still work without JavaScript) but has the same three problems. Checklist:

- Titles: full pages already have `<title>`; htmx copies it.
- Focus: boosted swaps do not move focus. Add the `pushedIntoHistory` listener above, or an
  `autofocus` on `<h1>` in boosted responses (the server sees `HX-Boosted: true` in 2.x).
- Scroll: htmx 2.x scrolls to the top on boost (`scrollIntoViewOnBoost`); this does not move focus.
- htmx 4.x: inheritance is explicit, so `hx-boost:inherited="true"` on the container.
- Error pages: in 2.x a 404/500 is not swapped, so a boosted link to a missing page "does nothing".
  Swap error pages (`responseHandling`) or let them load normally. In 4.x they are swapped.

## View transitions

`hx-swap="outerHTML transition:true"` animates the swap. Keep it short and disable it under
reduced motion (`motion.md`). Transitions do not replace the title/focus work.

## Sources

- htmx 2 docs, "History Support": https://htmx.org/docs/
- htmx 2 hx-push-url: https://htmx.org/attributes/hx-push-url/
- htmx 2 hx-boost: https://htmx.org/attributes/hx-boost/
- htmx 2 hx-swap (`ignoreTitle`, `transition`): https://htmx.org/attributes/hx-swap/
- htmx 2 config (`historyRestoreAsHxRequest`, `scrollIntoViewOnBoost`): https://htmx.org/reference/
- htmx 4 docs, "Browser History Support", "Link & Form Boosting": https://four.htmx.org/docs.md
- htmx 4 event renames: https://four.htmx.org/docs/whats-new-in-htmx-4
- WCAG 2.2 Understanding 2.4.2 Page Titled: https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html
- WCAG 2.2 Understanding 2.4.3 Focus Order: https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html
- Source checked: `loadHistoryFromServer` in htmx 2.0.11 and the history restore in htmx 4.0.2.
