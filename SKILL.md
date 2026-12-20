---
name: htmx-alpine-a11y
description: Build and review accessible (WCAG 2.2 AA) server-rendered interfaces that use htmx (2.x or 4.x) and Alpine.js 3. Use when writing or reviewing hx-get/hx-post/hx-swap markup, htmx fragments returned by a server, Alpine x-data components, modals, disclosures, tabs, menu buttons, autocomplete, toasts, loading indicators, form validation errors (422), or hx-push-url/hx-boost navigation, and whenever the user asks about focus management, live regions, screen readers, keyboard support or accessibility in an htmx or Alpine project.
license: MIT
---

# Accessible htmx + Alpine.js (WCAG 2.2 AA)

htmx swaps HTML; Alpine adds local behavior. Neither makes the result accessible by itself. The
recurring failures are always the same: **focus lost after a swap, changes nobody announces,
custom widgets without keyboard support, and version differences between htmx 2 and 4.**
Apply the rules below to every swap and every component you write or review.

## Step 0: know the versions

Check which htmx is loaded before writing attributes or event listeners (`htmx.version`, the
script URL, `package.json`). The patterns differ:

| Topic | htmx 2.x | htmx 4.x |
|---|---|---|
| Inheritance | implicit | explicit: `hx-target:inherited="..."` |
| 4xx/5xx responses | **not** swapped; 422 needs `htmx.config.responseHandling` | swapped (except 204/304); tune with `hx-status:422="..."` |
| Events | `htmx:afterSwap`, `htmx:beforeRequest`, ... | `htmx:after:swap`, `htmx:before:request`, ... (detail in `event.detail.ctx`) |
| `hx-delete` | sends the enclosing form | does **not**; add `hx-include="closest form"` |
| Disable during request | `hx-disabled-elt` | `hx-disable` (old `hx-disable` is now `hx-ignore`) |
| Scroll restored focus | `focus-scroll:true` | `focusScroll:true` |
| History | localStorage snapshot | re-fetches the page |

Full table and event map: `references/htmx-2-vs-4.md`. When unsure, write markup that works in
both: put `hx-target`/`hx-swap` on the element that makes the request, use `id`-based
`hx-swap-oob="innerHTML"`/`"beforeend"`, and listen to events with both names if a library must
support both.

## Step 0b: know the project's global htmx configuration

Projects override htmx defaults globally, and the override decides what your markup does. Before
applying a rule below, search the project for `htmx-config`, `htmx.config`, `beforeSwap` /
`before:swap`, `shouldSwap`, `isError`, `responseHandling`, `noSwap`, `implicitInheritance` and
`htmx-2-compat`, then follow what you find instead of the default.

The common trap in htmx 2.x is a listener that sets `shouldSwap = true` and `isError = false` for
every status >= 400. With it:

- a 500 **is** swapped: a delete button with `hx-swap="outerHTML"` on its row removes the row as if
  the delete had worked, and a list is replaced by an error text;
- `htmx:responseError` does not fire and `event.detail.successful` is `true`: test
  `event.detail.xhr.status` instead;
- to keep the content, call `event.preventDefault()` in `htmx:beforeSwap` for that target, and
  announce the failure in an existing live region.

-> `references/htmx-2-vs-4.md`, section 2

## The essential rules

### 1. Live regions exist before the swap

Status messages (counts, "Saved", errors not tied to a field) go into a `role="status"` (or
`role="alert"` for urgent ones) element that is **in the initial page, empty**. Responses change
its content with `hx-swap-oob="innerHTML"`; never replace the region element (`outerHTML`,
`hx-swap-oob="true"`) and never ship the region inside the swapped fragment.

```html
<p id="search-status" role="status"></p>                     <!-- in the page -->
<p id="search-status" hx-swap-oob="innerHTML">3 orders found.</p>  <!-- in the response -->
```

Announce outcomes, not mechanics. Do not announce what focus already conveys.
-> `references/live-regions.md`

### 2. Every swap that touches the focused element decides where focus goes

htmx (2.x and 4.x) restores focus after a swap **only to an element with the same `id`**, and
focuses the first `[autofocus]` element of the swapped content. Use both:

- Stable `id`s on controls a response re-renders (inputs, submit buttons, pagination links).
- `autofocus` in the **fragment** for the next logical target when the focused element is gone:
  next row after a delete, the error summary after a 422, the new heading after navigation, the
  empty-state message (`tabindex="-1"`) when a list becomes empty.
- Never send `autofocus` in a full-page render (the browser would skip the header on load).
- `focus-scroll` / `focusScroll` only controls scrolling of the restored focus; it moves nothing.
- Disabling the focused button (`hx-disabled-elt="this"` / `hx-disable="this"`) drops focus to
  `<body>`; prefer `hx-sync="this:drop"`, or set focus explicitly in the response.
- Keep focused elements visible: `scroll-padding` for sticky headers and toast stacks (2.4.11),
  and a visible focus style, including on `tabindex="-1"` headings (2.4.7).

-> `references/focus-after-swap.md`

### 3. Loading: visible text first, `aria-busy` as a hint

```html
<form hx-get="/orders" hx-target="#order-results" hx-indicator="#order-indicator" hx-sync="this:replace">
  ... <span id="order-indicator" class="htmx-indicator">Searching...</span>
</form>
```

- Indicators contain text. Hide them with `display:none`/`visibility:hidden`, never with
  `opacity:0` alone (htmx's default CSS uses `visibility:hidden`, which is fine).
- htmx does not set `aria-busy`; add it in `htmx:beforeRequest`/`htmx:afterRequest` (2.x) or
  `htmx:before:request`/`htmx:finally:request` (4.x).
- The outcome is announced by the live region, not by the indicator.

-> `references/loading-states.md`

### 4. Server validation errors: 422, marked fields, focus on the errors

- Server answers **422** with the form re-rendered: values kept, `aria-invalid="true"` on failing
  fields, error text linked with `aria-describedby` (hint id + error id), message says how to fix it
  (3.3.3), error not shown by color alone.
- htmx 2.x: add `{"code":"422","swap":true}` to `responseHandling` (meta config). htmx 4.x: swaps by default.
- Several errors: an error summary with `tabindex="-1"` + `autofocus`, linking to each field. One
  error, no summary: `autofocus` on the first invalid field.
- Keep native validation (`required`, `type=email`); in 2.x enable `htmx.config.reportValidityOfForms`.

-> `references/server-validation.md`

### 5. Modal dialogs: native `<dialog>` + `showModal()` first

`showModal()` makes the page inert, closes on Escape, exposes `aria-modal`, and returns focus to
the opener. Load content with `hx-get` into the dialog, then call `showModal()` after the swap.
Give the dialog `aria-labelledby` (its visible title), a visible close button, and a deliberate
initial focus (`autofocus`: title with `tabindex="-1"` for structured content, first field for a
form, least destructive button for a confirmation).

If `<dialog>` is not an option: Alpine Focus plugin, `role="dialog" aria-modal="true"`,
`x-trap.inert.noscroll="open"`, `@keydown.escape`, backdrop `@click.self` (never
`@click.outside` on the panel), and the dialog **inside** the `x-data` scope.

-> `references/modal-dialog.md`

### 6. Use native elements, then the APG pattern, never improvise

| Need | Use |
|---|---|
| Show/hide a section | `<details>/<summary>`; else a `<button aria-expanded aria-controls>` (APG Disclosure) |
| Tabs | APG Tabs: roving `tabindex`, Left/Right/Home/End, automatic activation only if panels have no latency (manual for `hx-get` panels) |
| Actions menu | APG Menu Button: `aria-haspopup="menu"`, `aria-expanded`, focus first item on open, arrows/Home/End, Escape returns to the button |
| Pick from a remote list | Prefer search form + results + status count. A real `role="combobox"` only by following the APG example exactly |
| Navigate / act | `<a href>` navigates, `<button>` acts. No clickable `div`/`span` |

-> `references/disclosure.md`, `references/tabs.md`, `references/menu-button.md`, `references/combobox.md`

### 7. Toasts: announce, do not grab focus, give time

Container `role="status" aria-atomic="false"` in the initial page; responses append with
`hx-swap-oob="beforeend"`; never focus a toast; auto-dismiss only non-critical messages after
several seconds, paused on hover/focus; errors stay; dismiss button of at least 24x24 px; reserve
space so the stack never covers focus. -> `references/toasts.md`

### 8. Navigation swaps restore what a page load gives for free

For `hx-push-url` and `hx-boost`: a `<title>` in the fragment (htmx updates `document.title`),
focus on the new `<h1 tabindex="-1">` (or the region heading), `aria-current="page"` on the
active link, and a full page for direct loads of the pushed URL. Handle back/forward
(`htmx:historyRestore` in 2.x). In 2.x set `historyRestoreAsHxRequest: false` when the server
returns fragments for `HX-Request`, and send `Vary: HX-Request`. In 4.x the server must answer a
request that has `HX-History-Restore-Request: true` with the full page.
-> `references/navigation-history.md`

### 9. Motion is optional for the user

Honor `prefers-reduced-motion: reduce` for CSS transitions, Alpine `x-transition`, spinners and
htmx view transitions (`transition:true`, `globalViewTransitions` in 2.x / `transitions` in 4.x).
Keep swap animations short. -> `references/motion.md`

### 10. Progressive enhancement where it is cheap

Forms keep `action`/`method`; the server answers the same URL with a fragment (`HX-Request`) or a
full page / 303 redirect. Delete buttons live in a `<form method="post">`. `x-cloak` only on
things meaningless without JavaScript (it hides forever without it). Server-render initial ARIA
state. -> `references/progressive-enhancement.md`

### 11. Alpine and htmx cooperate without glue

Alpine's MutationObserver initializes `x-data` that htmx swaps in, and runs `destroy()` on removed
components: **no `Alpine.initTree()` after htmx swaps** (only for shadow DOM or content inserted
inside `Alpine.mutateDom()`). Listen to htmx 2 events from Alpine with the kebab-case names
(`@htmx:after-swap`), not camelCase. Do not let `x-show` and htmx's settle step both own the
`style` of an element with a stable id inside a swap. -> `references/alpine-htmx-integration.md`

## Default config for htmx 2.x projects

```html
<meta name="htmx-config" content='{
  "responseHandling":[
    {"code":"204","swap":false},
    {"code":"[23]..","swap":true},
    {"code":"422","swap":true},
    {"code":"[45]..","swap":false,"error":true},
    {"code":"...","swap":true}],
  "historyRestoreAsHxRequest":false,
  "reportValidityOfForms":true}'>
```

htmx 4.x equivalents: 422 already swaps; use `hx-status:5xx="swap:none"` where an error page
must not replace content, and announce failures from `htmx:response:error` / `htmx:error`.

## Review checklist

Run through this for every template, fragment and component:

- [ ] Every interactive element is a native `<a href>`, `<button>`, form control, or follows an APG
      pattern completely. No clickable `div`/`span`.
- [ ] Every control has an accessible name; repeated controls include the item ("Delete *Task A*").
- [ ] Every form field has a `<label for>`; hints and errors linked with `aria-describedby`.
- [ ] Every swap: where is focus afterwards? Stable `id` or `autofocus` decides it, never `<body>`.
- [ ] Every status change reaches a live region that existed before the swap.
- [ ] 4xx/5xx behavior matches the htmx version (2.x: `responseHandling`; 4.x: `hx-status`) **and**
      the project's global configuration (Step 0b). A 500 never looks like success.
- [ ] No reliance on implicit inheritance if the code may run on htmx 4.
- [ ] Modals: name, initial focus, Escape, trapped Tab, focus returned, inert background.
- [ ] Tabs, menus, disclosures: `aria-selected`/`aria-expanded` kept in sync, keys per APG.
- [ ] Loading: visible text indicator; double submit prevented without killing focus.
- [ ] Navigation swaps: title, focus to heading, `aria-current`, full page on direct load.
- [ ] Visible focus everywhere, not obscured by sticky or fixed elements.
- [ ] Text contrast at least 4.5:1 (3:1 large text); borders, focus rings and icons at least 3:1.
- [ ] Targets at least 24x24 CSS px (44x44 preferred).
- [ ] `prefers-reduced-motion` respected.
- [ ] `x-cloak` CSS present; nothing essential cloaked; initial ARIA state server-rendered.

## Testing

- **Keyboard only**: Tab through every flow; after each swap, press Tab once and check you land
  where you expect, not at the top of the page.
- **Screen reader**: NVDA or JAWS with Firefox/Chrome, VoiceOver with Safari. Listen for every
  status change; check names and states of tabs, menus, expanded sections.
- **Contrast**: wait for transitions to finish before running axe, also after switching theme. A
  measured color that is not in your palette was probably sampled mid-transition.
- **Automated**: axe or Lighthouse catch static problems (names, contrast, roles) but not focus
  order or announcements. Browser tests (Playwright) for focus: **poll** for the expected focus
  or visibility, because Alpine updates and htmx settle are asynchronous.
- **Reduced motion**: emulate `prefers-reduced-motion: reduce` and repeat the main flows.
- The runnable demo in `examples/` exercises the main patterns; `examples/keyboard-test.js`
  checks them in Chromium on htmx 2.x and 4.x.

## Index

| File | Topic |
|---|---|
| `references/htmx-2-vs-4.md` | Version differences relevant to accessibility, event map, renames |
| `references/live-regions.md` | Status messages, `role=status`/`alert`, OOB into existing regions |
| `references/focus-after-swap.md` | Focus restore, `autofocus`, deleted elements, `focus-scroll`, morph |
| `references/loading-states.md` | `hx-indicator`, `aria-busy`, disabling without losing focus |
| `references/server-validation.md` | 422 swaps, `aria-invalid`, `aria-describedby`, error summary |
| `references/modal-dialog.md` | `<dialog>` + `showModal()`, `hx-get` content, `x-trap` alternative |
| `references/disclosure.md` | `<details>`, Alpine disclosure, lazy content, accordion |
| `references/tabs.md` | APG tabs in Alpine, automatic vs manual activation, htmx panels |
| `references/menu-button.md` | APG menu button in Alpine, htmx actions |
| `references/combobox.md` | When not to build one; active search; correct combobox skeleton |
| `references/toasts.md` | Toast stack, timing, OOB append, Alpine component, error toasts |
| `references/navigation-history.md` | `hx-push-url`, `hx-boost`, title, focus, back/forward |
| `references/motion.md` | `prefers-reduced-motion`, view transitions, `x-transition` |
| `references/progressive-enhancement.md` | Forms without JS, `x-cloak`, script loading, SRI, CSP |
| `references/alpine-htmx-integration.md` | MutationObserver, events from Alpine, `x-id`, `$nextTick` |
| `references/common-mistakes.md` | Clickable divs, `x-show` pitfalls, inheritance, `outerHTML` and focus |
| `references/sources.md` | All primary sources consulted |
| `examples/` | `demo.html` + `server.js` (Node stdlib) + `keyboard-test.js` |
