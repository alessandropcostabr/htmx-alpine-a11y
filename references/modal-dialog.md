# Modal dialog (APG Dialog (Modal) pattern)

Required behavior (APG):

- On open, focus moves **into** the dialog.
- Tab / Shift+Tab cycle inside the dialog; the page behind cannot be reached.
- Escape closes.
- On close, focus returns to the element that opened it (or a logical next place if it is gone).
- The dialog has an accessible name (`aria-labelledby` pointing at its visible title).
- Only mark it modal if the rest of the page is really inert and visually obscured.

## Preferred: native `<dialog>` + `showModal()`

`showModal()` gives you most of this for free: the rest of the document becomes inert (no focus,
no clicks, hidden from assistive tech), Escape fires `cancel` and closes, it is exposed with
`aria-modal="true"`, and on close the browser restores focus to the previously focused element
(HTML "close the dialog" steps).

```html
<button type="button" hx-get="/contacts/7" hx-target="#dialog-body" hx-swap="innerHTML">
  Details<span class="visually-hidden"> for Ada Example</span>
</button>

<dialog id="contact-dialog" aria-labelledby="dialog-title">
  <div id="dialog-body"></div>
</dialog>
```

```html
<!-- Response of GET /contacts/7 -->
<h2 id="dialog-title" tabindex="-1" autofocus>Ada Example</h2>
<dl><dt>Email</dt><dd><a href="mailto:ada@example.com">ada@example.com</a></dd></dl>
<form method="dialog"><button type="submit">Close</button></form>
```

Open it once the content is in place:

```js
// htmx 2.x: afterSwap fires on the swapped content, so event.target is #dialog-body
document.addEventListener('htmx:afterSwap', (event) => {
  if (event.target.id !== 'dialog-body') return;
  const dialog = document.getElementById('contact-dialog');
  if (!dialog.open) dialog.showModal();
});
```

```js
// htmx 4.x: after:swap fires on the requesting element; read the target from ctx
document.addEventListener('htmx:after:swap', (event) => {
  if (event.detail.ctx.target.id !== 'dialog-body') return;
  const dialog = document.getElementById('contact-dialog');
  if (!dialog.open) dialog.showModal();
});
```

Initial focus: `showModal()` focuses the first `[autofocus]` descendant, else the first focusable
one. APG: if the content has structure (lists, tables, paragraphs) or is long, focus a static
element at the top, such as the title with `tabindex="-1"`; for a destructive confirmation focus
the least destructive button; for a simple form focus the first field.

Notes:

- Always include a visible close button (`<form method="dialog">` works without extra script).
- Backdrop click does not close a native dialog by default. The `closedby="any"` attribute adds
  light dismiss in browsers that support it; do not depend on it.
- Focus may move to the browser UI after the last element instead of wrapping to the first one.
  That is how native modal dialogs work; page content stays unreachable.
- The previously focused element is restored on close **only if it still exists**. If a response
  replaced the trigger while the dialog was open (for example, the dialog saved the row and the
  list was re-rendered), keep the trigger's `id` stable and focus it yourself on `close`:

```js
dialog.addEventListener('close', () => {
  const trigger = document.getElementById(dialog.dataset.returnTo);
  if (trigger && !dialog.contains(document.activeElement)) trigger.focus();
});
```

- Forms inside the dialog: a 422 response swapped into the dialog follows `server-validation.md`
  (the error summary gets `autofocus`, which stays inside the dialog). On success, return content
  that closes the dialog, e.g. an `HX-Trigger: contact-saved` response header and a listener that
  calls `dialog.close()`, then announce the result with a toast.

## Alternative: Alpine + Focus plugin (`x-trap`)

When a `<dialog>` is not an option (design system constraints, an existing overlay component),
the Alpine Focus plugin's `x-trap` traps Tab, focuses the first focusable element and returns
focus to the previously focused element when the expression becomes false.

```html
<script defer src="https://cdn.jsdelivr.net/npm/@alpinejs/focus@3.17.6/dist/cdn.min.js"
        integrity="sha384-ysJcnHb6oCzqAGKdoTm+IqKqmPKgxHT+ApZCawkyWOJfMq15WvzW3RRmHl7tWpEY" crossorigin="anonymous"></script>
<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.17.6/dist/cdn.min.js"
        integrity="sha384-xIMl+lkjsDN8G/RIDBscY4bn6EwDgUiYfxXAt02gtaARqjJCvekwd9j1fMnY6n5x" crossorigin="anonymous"></script>
```

```html
<div x-data="{ open: false }" @contact-loaded.window="open = true">
  <button type="button" hx-get="/contacts/7" hx-target="#overlay-body" hx-swap="innerHTML">Details</button>

  <div class="backdrop" x-show="open" x-cloak @click.self="open = false">
    <div role="dialog" aria-modal="true" aria-labelledby="overlay-title"
         x-trap.inert.noscroll="open" @keydown.escape="open = false">
      <div id="overlay-body"></div>
      <button type="button" @click="open = false">Close</button>
    </div>
  </div>
</div>
```

Open it when the content has arrived (a plain listener also works under a CSP that blocks `eval`,
which `hx-on` needs):

```js
document.addEventListener('htmx:afterSwap', (e) => {            // 4.x: 'htmx:after:swap', e.detail.ctx.target
  if (e.target.id === 'overlay-body') window.dispatchEvent(new CustomEvent('contact-loaded'));
});
```

What the modifiers do (Focus plugin docs and source):

- `.inert`: while trapped, sets `aria-hidden="true"` on the trap's siblings and its ancestors'
  siblings, and removes it after. Note that it is `aria-hidden`, not the `inert` attribute: it hides
  the page from assistive tech; the trap itself keeps keyboard focus in.
- `.noscroll`: removes page scrolling while open.
- `.noreturn`: do not return focus on release (useful for comboboxes, not for dialogs).
- `.noautofocus`: do not focus the first element; then focus something yourself.

Rules for this variant:

- The dialog must be a descendant of the `x-data` element that owns `open`, or Alpine never
  processes its `x-show`/`x-cloak` and it renders on page load.
- Close on backdrop with `@click.self` on the backdrop. Do **not** use `@click.outside` on the
  dialog when the opener lives outside it: the opening click itself counts as "outside" and the
  dialog closes in the same event.
- `aria-modal="true"` only because `.inert` + the trap + the backdrop make the rest unreachable
  (APG warning).
- Escape: `@keydown.escape` on the dialog (focus is inside it). Use `.window` only if nothing
  else on the page handles Escape.

## Sources

- APG Dialog (Modal) pattern: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- MDN `<dialog>` (accessibility, `autofocus`, `closedby`): https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog
- HTML Standard, the dialog element ("close the dialog" restores the previously focused element): https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element
- Alpine Focus plugin (`x-trap`, `.inert`, `.noscroll`, `$focus`): https://alpinejs.dev/plugins/focus
- Alpine Focus plugin source (`setInert` uses `aria-hidden`): https://github.com/alpinejs/alpine/blob/main/packages/focus/src/index.js
- htmx 2 events: https://htmx.org/events/
- htmx 4 event renames: https://four.htmx.org/docs/whats-new-in-htmx-4
