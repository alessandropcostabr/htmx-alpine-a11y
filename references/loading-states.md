# Loading states: `hx-indicator`, `aria-busy`, disabling

Three different jobs, three different tools:

| Job | Tool | Who benefits |
|---|---|---|
| Show that something is happening | `hx-indicator` + visible text | Everyone sighted |
| Tell assistive tech that a region is being updated | `aria-busy="true"` on the target | Some screen readers (support varies) |
| Prevent a second submit | `hx-sync="this:drop"`, or `hx-disabled-elt` (2.x) / `hx-disable` (4.x) | Data integrity |

The outcome ("5 orders found", "Saved") is announced through a live region (`live-regions.md`).

## `hx-indicator`

```html
<form hx-get="/orders" hx-target="#order-results" hx-indicator="#order-indicator">
  ...
  <button type="submit">Search</button>
  <span id="order-indicator" class="htmx-indicator">Searching...</span>
</form>
```

- Include **text**, not only a spinner. An icon-only spinner needs an accessible name and still
  says nothing useful when it is invisible.
- htmx's default CSS (both versions) is `.htmx-indicator{opacity:0;visibility:hidden}`. Because of
  `visibility:hidden` the hidden indicator is also out of the accessibility tree. If you write
  your own CSS, hide with `display:none` or `visibility:hidden`, **never `opacity:0` alone**: the
  text would be read by screen readers all the time.
- An indicator becoming visible is **not** announced. Do not rely on it for screen reader users.
- Turn off the default CSS if you ship your own: `htmx.config.includeIndicatorStyles = false`
  (2.x), `htmx.config.includeIndicatorCSS = false` (4.x).

```css
.htmx-indicator { display: none; }
.htmx-request .htmx-indicator, .htmx-request.htmx-indicator { display: inline-flex; }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
```

## `aria-busy`

htmx does not set `aria-busy` (there is no `aria-busy` in either source). Add it with two event
listeners:

```js
// htmx 2.x
document.addEventListener('htmx:beforeRequest', (e) => {
  if (e.detail.target) e.detail.target.setAttribute('aria-busy', 'true');
});
document.addEventListener('htmx:afterRequest', (e) => {
  if (e.detail.target) e.detail.target.removeAttribute('aria-busy');
});
```

```js
// htmx 4.x: htmx:finally:request runs on success, error and abort
document.addEventListener('htmx:before:request', (e) => {
  e.detail.ctx.target?.setAttribute('aria-busy', 'true');
});
document.addEventListener('htmx:finally:request', (e) => {
  e.detail.ctx.target?.removeAttribute('aria-busy');
});
```

Notes:

- `aria-busy` is a hint. Some screen readers hold live region announcements inside a busy region
  until it is cleared; others ignore it. Never make it the only signal.
- With `outerHTML` the target is replaced; the new element simply does not carry `aria-busy`.
- In Alpine, `:aria-busy="loading"` with `loading = false` **removes** the attribute (Alpine keeps
  `"false"` only for `aria-pressed`, `aria-checked`, `aria-expanded`, `aria-selected`). That is the
  correct result here.

## Preventing double submits without losing focus

Disabling the control that has focus moves focus to `<body>` (browser focus fixup, verified in
Chromium), which also defeats htmx's focus restore. Options, best first:

```html
<!-- 1. Drop new requests while one is in flight. Focus stays on the button. -->
<form hx-post="/contacts" hx-target="this" hx-swap="outerHTML" hx-sync="this:drop">

<!-- 2. Disable, and let the response decide focus with autofocus (see focus-after-swap.md) -->
<form hx-post="/tasks/7/delete" hx-target="#tasks" hx-disabled-elt="find button">   <!-- 2.x -->
<form hx-post="/tasks/7/delete" hx-target="#tasks" hx-disable="find button">        <!-- 4.x -->
```

Disabling **other** controls (a fieldset the user is not focused in, a "Load more" next to the
search box) is fine.

## Long operations

If a request can take several seconds, announce the start once, politely, and the end:

```html
<p id="export-status" role="status"></p>
<!-- before: "Preparing export..." via hx-on or a listener; after: OOB "Export ready. Download CSV." -->
```

And give a way to cancel (htmx 2.x/4.x: send `htmx:abort` to the element).

## Sources

- htmx 2 hx-indicator: https://htmx.org/attributes/hx-indicator/
- htmx 2 hx-disabled-elt: https://htmx.org/attributes/hx-disabled-elt/
- htmx 2 hx-sync: https://htmx.org/attributes/hx-sync/
- htmx 2 events: https://htmx.org/events/
- htmx 4 docs, "Request Indicators", "Disabling Elements", "Synchronizing Requests": https://four.htmx.org/docs.md
- htmx 4 event and config renames: https://four.htmx.org/docs/whats-new-in-htmx-4
- Alpine `x-bind` (boolean attributes): https://alpinejs.dev/directives/bind
- Source checked: indicator CSS in `dist/htmx.js` of htmx.org@2.0.11 (`insertIndicatorStyles`) and @4.0.2 (`#initRequestIndicatorCss`); Alpine 3.17.6 `bindAttribute`.
