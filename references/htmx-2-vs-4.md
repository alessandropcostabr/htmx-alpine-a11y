# htmx 2.x vs 4.x: what changes for accessibility

Pinned while writing: htmx **2.0.11** (`latest` on npm) and **4.0.2** (`next` on npm).
Check the version in the project (`htmx.version` in the console, or the script URL) before
applying any snippet. When a pattern differs, every reference file shows both.

## 1. Attribute inheritance is explicit in 4.x

htmx 2 inherits attributes such as `hx-target`, `hx-swap`, `hx-confirm` and `hx-boost` from
ancestors implicitly. htmx 4 only inherits with the `:inherited` modifier.

```html
<!-- htmx 2.x: children inherit hx-target implicitly -->
<div hx-target="#results">
  <button hx-get="/contacts?page=2">Next page</button>
</div>

<!-- htmx 4.x: must be explicit -->
<div hx-target:inherited="#results">
  <button hx-get="/contacts?page=2">Next page</button>
</div>
```

A11y consequence: an upgrade that silently drops inheritance swaps into the wrong place (often the
button itself, the default target), destroying the focused element and the live region.
**Safest for both versions: put `hx-target`/`hx-swap` on the element that issues the request.**
Revert switch: `htmx.config.implicitInheritance = true`. `hx-boost` on `<body>` also needs
`hx-boost:inherited="true"` in 4.x.

## 2. Error responses (4xx/5xx) are swapped by default in 4.x

htmx 2 does not swap 4xx/5xx; it fires `htmx:responseError`. A server-side validation response
(`422` + re-rendered form) needs `htmx.config.responseHandling`:

```html
<!-- htmx 2.x -->
<meta name="htmx-config" content='{"responseHandling":[
  {"code":"204","swap":false},
  {"code":"[23]..","swap":true},
  {"code":"422","swap":true},
  {"code":"[45]..","swap":false,"error":true},
  {"code":"...","swap":true}]}'>
```

htmx 4 swaps every response except `204` and `304`. Fine-tune per element with `hx-status`:

```html
<!-- htmx 4.x -->
<form hx-post="/contacts" hx-target="this" hx-swap="outerHTML"
      hx-status:5xx="swap:none">
```

Revert switch: `htmx.config.noSwap = [204, 304, '4xx', '5xx']`. A11y consequence in 4.x: a 500
error page can now replace your form or list. Either return an error fragment that makes sense in
the target, or use `hx-status:5xx="swap:none"` and announce the failure (see `toasts.md`).

### A global override changes all of this

Many htmx 2 projects swap every error with a listener like this one:

```js
document.addEventListener('htmx:beforeSwap', (event) => {
  if (event.detail.xhr.status >= 400) {
    event.detail.shouldSwap = true;
    event.detail.isError = false;
  }
});
```

Consequences (read in the 2.0.11 source): errors are swapped into the target, `htmx:responseError`
never fires, and `event.detail.successful` is `true` in `htmx:afterRequest`. Code that relies on
either one reports success for a 500. Decide by status, and cancel the swap where the content must stay:

```js
document.addEventListener('htmx:beforeSwap', (event) => {
  if (event.detail.target.id !== 'order-results' || event.detail.xhr.status < 500) return;
  event.preventDefault();
  document.getElementById('search-status').textContent = 'Search failed. Try again.';
});
```

In 4.x look for `htmx.config.noSwap`, inherited `hx-status:*` attributes and the `htmx-2-compat`
extension. `htmx:response:error` fires for every status >= 400, swapped or not.

## 3. Event names

All 4.x events follow `htmx:phase:action`. The ones used in this skill:

| htmx 2.x | htmx 4.x | Used for |
|---|---|---|
| `htmx:beforeRequest` | `htmx:before:request` | set `aria-busy` |
| `htmx:afterRequest` | `htmx:after:request` (+ `htmx:finally:request` always runs) | clear `aria-busy` |
| `htmx:beforeSwap` | `htmx:before:swap` | remember where focus should go |
| `htmx:afterSwap` | `htmx:after:swap` | open a dialog after its content arrives |
| `htmx:afterSettle` | `htmx:after:settle` | move focus after the DOM is final |
| `htmx:responseError` | `htmx:response:error` | announce HTTP errors |
| `htmx:sendError`, `htmx:timeout` | `htmx:error` | announce network errors |
| `htmx:historyRestore` (after restore) | `htmx:before:history:restore` (before the re-fetch; the restore is a normal request, so focus on its `htmx:after:settle`) | focus after back/forward |
| `htmx:load` | `htmx:after:process` | init third-party widgets |

Event detail differs too: 2.x puts `target`, `elt`, `xhr` on `event.detail`; 4.x puts a request
context on `event.detail.ctx` (`ctx.target`, `ctx.sourceElement`, `ctx.response.status`).

Where they are dispatched also differs (read in the 4.0.2 source): in 2.x `htmx:afterSwap` and
`htmx:afterSettle` fire on the swapped-in elements; in 4.x `htmx:before:swap`/`htmx:after:swap`
fire on `ctx.sourceElement` (the element that made the request) and `htmx:after:settle` on the
target. If the swap removed the source element, 4.x dispatches `after:swap` on the target instead;
if the target is gone too (a "Delete" button inside a row swapped with `outerHTML`), the event fires
on a detached node and never bubbles to `document`. Listen on `document`, check
`event.detail.ctx.target`, and prefer `[autofocus]` in the response for focus (works in both).

htmx 2 also dispatches a kebab-case copy of each event (`htmx:after-swap`), which is what you
listen to from Alpine (`@htmx:after-swap`), because HTML attribute names are lowercased.
In 4.x the names have no capitals, so `@htmx:after:swap` works directly, and the kebab-case copy is
gone: `@htmx:after-swap` listeners stop firing without any error.

### What the official migration helpers miss (tested on 4.0.2)

- `upgrade-check` does not flag kebab-case listeners (`@htmx:after-request`) nor code that reads
  `event.detail.xhr`, `detail.headers` or `detail.verb`. Search for both by hand.
- The `htmx-2-compat` extension re-fires only the camelCase names, with the **4.x detail**. A
  `htmx:configRequest` listener that sets `event.detail.headers[...]` throws, and the request goes
  out without the header (a CSRF token, for example). Port those listeners first:
  `event.detail.ctx.request.headers[...]` in `htmx:config:request`.
- `htmx-2-compat` also restores "4xx/5xx are not swapped", which breaks projects that swap errors.
- `htmx.config.attributesToSettle` is gone. If it kept htmx from overwriting the inline `style` that
  Alpine's `x-show` writes (closed menus reopening after a swap), load the official
  `hx-alpine-compat` extension before Alpine.

## 4. `hx-delete` no longer sends the enclosing form

htmx 4 treats `hx-delete` like `hx-get`: the enclosing form's inputs are not included. Add
`hx-include="closest form"` if the server needs them (a CSRF token field, for example). Not an
a11y change in itself, but a missing CSRF token turns into a 403 that 4.x will swap into the page.

## 5. Renamed attributes and config that touch a11y patterns

| htmx 2.x | htmx 4.x | Notes |
|---|---|---|
| `hx-disabled-elt` | `hx-disable` | Disable elements during the request |
| `hx-disable` | `hx-ignore` | Skip htmx processing. Rename this one **first** to avoid conflicts |
| `hx-swap="... focus-scroll:true"` | `hx-swap="... focusScroll:true"` | Scroll the restored focus into view |
| `htmx.config.globalViewTransitions` | `htmx.config.transitions` | View transitions |
| `htmx.config.includeIndicatorStyles` | `htmx.config.includeIndicatorCSS` | Default indicator CSS |
| `htmx.config.responseHandling` | `hx-status` + `htmx.config.noSwap` | Per-status behavior |
| history snapshot in localStorage | re-fetches the page (extension `hx-history-cache` restores caching) | Back/forward |
| morph via idiomorph extension | `innerMorph` / `outerMorph` swap styles in core | Morph preserves focus |

## 6. Same in both (verified in source)

- Focus restore after a swap works only for an element with an `id` that exists in the new content.
- The first `[autofocus]` element in swapped content gets focus after settle.
- A `<title>` in the response updates `document.title` unless `ignoreTitle:true`. In 4.x this happens
  after the swap and its view transition, so later than the focus move: tests must poll for it.
- Default indicator CSS: `.htmx-indicator{opacity:0;visibility:hidden}`, shown under `.htmx-request`.
- `hx-swap-oob="innerHTML"` / `"beforeend"` on an element with the target's `id`.

## Sources

- htmx 2 docs: https://htmx.org/docs/ (sections "Configuring Response Handling", "History Support")
- htmx 2 config reference: https://htmx.org/reference/
- htmx 2 hx-swap: https://htmx.org/attributes/hx-swap/
- htmx 4 docs: https://four.htmx.org/docs.md (sections "Migrating From htmx 2.x to 4.x", "Attribute Inheritance", "HTTP Response Code Handling")
- What's new in htmx 4: https://four.htmx.org/docs/whats-new-in-htmx-4 (tables "Renames and Removals", "Events", "Config")
- htmx 4 hx-swap: https://four.htmx.org/reference/attributes/hx-swap
- htmx 4 hx-status: https://four.htmx.org/reference/attributes/hx-status
- htmx 4 hx-disable: https://four.htmx.org/reference/attributes/hx-disable
- Source checked: `dist/htmx.js` of htmx.org@2.0.11 and htmx.org@4.0.2 on jsDelivr.
