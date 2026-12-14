# Progressive enhancement and `x-cloak`

htmx's own docs tie accessibility to progressive enhancement: build on links and forms that work,
then enhance. Not every widget can work without JavaScript (tabs, a modal, live search as you
type), but the core tasks (create, edit, delete, search, navigate) usually can.

## Forms that work without JavaScript

Give every htmx form a real `action` and `method`, and make the server answer both kinds of
request from the same URL.

```html
<form action="/contacts" method="post"
      hx-post="/contacts" hx-target="this" hx-swap="outerHTML">
```

Server logic per request:

| Request | Valid | Invalid |
|---|---|---|
| `HX-Request: true` | 200 + fragment (+ OOB updates) | 422 + form fragment with errors |
| No `HX-Request` (plain form post) | 303 redirect (Post/Redirect/Get) | 422 + **full page** with the form fragment inside, title prefixed "Error: " |

- Send `Vary: HX-Request` on responses that differ.
- Reuse the same fragment renderer for both paths so the markup cannot drift.
- Delete buttons: wrap them in a `<form method="post" action="/tasks/7/delete">`. A
  `<button hx-delete>` alone does nothing without JavaScript (and in htmx 4.x `hx-delete` does not
  send the enclosing form's fields).
- Search: `<form role="search" action="/orders" method="get">`; the no-JS path renders the full
  page with results.
- Links that load content: keep `href` pointing at a URL that renders the full page.

## `x-cloak`

`x-cloak` hides an element until Alpine has initialized it, which avoids a flash of content that
should start hidden (an open menu, an empty modal).

```css
[x-cloak] { display: none !important; }
```

Accessibility consequences:

- `display:none` also hides it from assistive tech. **Without JavaScript, `x-cloak` content stays
  hidden forever.** Only cloak what is meaningless without JavaScript (menus, modals, the tab
  list) or what starts hidden anyway.
- Never cloak primary content or navigation. If the content must be readable without JavaScript,
  render it visible and let Alpine hide it on init (accept the flash) or restructure (sections with
  headings instead of tabs).
- The `x-cloak` CSS must be in the page's own stylesheet, loaded before content. If the CSS is
  missing (stale minified file), every cloaked modal and menu renders open on page load.
- Elements that start hidden **and** carry state attributes (`aria-expanded="false"`,
  `aria-selected`, `tabindex`) should be server-rendered with the correct initial values, so the
  page is coherent before Alpine runs.

## Scripts

- Load Alpine with `defer`; load plugins before Alpine core.
- Register `Alpine.data()` / `Alpine.store()` inside an `alpine:init` listener that is attached
  **before** Alpine starts (inline script before the deferred Alpine tag, or a deferred script
  placed before it).
- Pin versions and use Subresource Integrity when loading from a CDN, or vendor the files.

```html
<script src="https://cdn.jsdelivr.net/npm/htmx.org@2.0.11/dist/htmx.min.js"
        integrity="sha384-2OatzQy1H+Zd/IIrjr1TcuDGqLXeHhbooAyJY1KdQMKnr4LZ22k31GBLdYKHmVjg"
        crossorigin="anonymous"></script>
<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.17.6/dist/cdn.min.js"
        integrity="sha384-xIMl+lkjsDN8G/RIDBscY4bn6EwDgUiYfxXAt02gtaARqjJCvekwd9j1fMnY6n5x"
        crossorigin="anonymous"></script>
```

(Hashes computed with `openssl dgst -sha384 -binary file | openssl base64 -A` on the exact files;
the htmx hash matches the one published in the htmx 2 docs. Recompute when you change versions.)

## CSP note

Standard Alpine evaluates expressions with `new Function`, so it needs `'unsafe-eval'` in
`script-src`; `hx-on` attributes need it too. Under a strict CSP use the Alpine CSP build and
plain event listeners (as the demo does for its htmx glue).

## Sources

- htmx 2 docs, "Progressive Enhancement" and accessibility notes: https://htmx.org/docs/
- htmx 4 docs, "Boosting & Progressive Enhancement", "Accessibility": https://four.htmx.org/docs.md
- htmx 4 `hx-delete` change: https://four.htmx.org/docs/whats-new-in-htmx-4
- Alpine `x-cloak`: https://alpinejs.dev/directives/cloak
- Alpine installation (`defer`): https://alpinejs.dev/essentials/installation
- Alpine Focus plugin page (plugins load before core): https://alpinejs.dev/plugins/focus
- Alpine CSP build: https://alpinejs.dev/advanced/csp
