# Focus after a swap (WCAG 2.4.3, 2.4.7, 2.4.11)

When htmx replaces the element that has keyboard focus, the browser drops focus to `<body>`.
The next Tab starts from the top of the page, or from wherever the browser kept its sequential
navigation point. Screen reader users hear nothing and lose their place. Every swap that can
touch the focused element needs a decision: **where does focus go now?**

## What htmx does on its own (2.x and 4.x, read in source)

1. Before an `innerHTML`/`outerHTML` swap it remembers `document.activeElement`.
2. After the swap, if that element is gone, it looks up **an element with the same `id`** in the
   new content and focuses it (restoring the text selection for inputs).
3. After settle, it focuses the first `[autofocus]` element inside the new content.

So:

- Give a **stable `id`** to every control that a response re-renders (filter inputs, the submit
  button of a form that swaps itself, a pagination link). Without an `id`, focus is lost.
- Use **`autofocus` in the response** to say where focus goes when the focused element is gone.

## Deciding the destination

| Situation | Move focus to |
|---|---|
| Form re-rendered with errors | The error summary (or the first invalid field if there is no summary). See `server-validation.md` |
| Form saved and re-rendered empty | Keep it on the submit button (stable `id`) or the first field, if "add another" is the next step |
| Row deleted | The same control in the next row; if it was the last row, the previous row; if the list is now empty, the empty-state message (`tabindex="-1"`) or the list heading |
| Region navigated (`hx-push-url`) | The new heading (`tabindex="-1"`) |
| Content loaded into a dialog | Inside the dialog (see `modal-dialog.md`) |
| Search results while typing | Nowhere: leave focus in the input; announce the count (see `live-regions.md`) |
| Inline edit saved (click-to-edit) | The "Edit" button that replaced the form, with the same `id` across both states |

## Pattern: the server decides with `autofocus`

The server knows what it removed, so it can mark the next focus target. Works identically in
htmx 2.x and 4.x and needs no JavaScript.

```html
<!-- Trigger: each row -->
<li id="task-7">
  <span>Review pull request</span>
  <form action="/tasks/7/delete" method="post"
        hx-post="/tasks/7/delete" hx-target="#tasks" hx-swap="innerHTML">
    <button type="submit" id="task-7-delete">Delete<span class="visually-hidden"> Review pull request</span></button>
  </form>
</li>
```

```html
<!-- Response: the list without task 7, autofocus on the next row's button -->
<ul>
  <li id="task-8">... <button type="submit" id="task-8-delete" autofocus>Delete ...</button></li>
</ul>
<!-- or, when the list is empty -->
<p id="tasks-empty" tabindex="-1" autofocus>No tasks left.</p>
```

Only add `autofocus` to **fragments** (`HX-Request: true`). In a full page render the browser
honors it on load and throws the user past the header and skip link.

## Pattern: client-side fallback (when the server cannot know)

Record, before the request, whether focus is inside the target; after settle, if focus ended on
`<body>`, send it to a declared fallback.

```html
<div id="contacts" data-focus-fallback="#contacts-heading">...</div>
```

```js
// htmx 2.x
let fallback = null;
document.addEventListener('htmx:beforeRequest', (e) => {
  const t = e.detail.target;
  fallback = t && t.contains(document.activeElement) ? t.dataset.focusFallback : null;
});
document.addEventListener('htmx:afterSettle', () => {
  if (fallback && (document.activeElement === document.body || !document.activeElement)) {
    const el = document.querySelector(fallback);
    if (el) el.focus();
  }
  fallback = null;
});
```

```js
// htmx 4.x: same logic, different names and detail shape
document.addEventListener('htmx:before:request', (e) => {
  const t = e.detail.ctx.target;
  fallback = t && t.contains(document.activeElement) ? t.dataset.focusFallback : null;
});
document.addEventListener('htmx:after:settle', () => { /* same body as above */ });
```

The fallback target needs `tabindex="-1"` if it is not focusable (a heading).

## `focus-scroll` is about scrolling, not focus

`hx-swap="outerHTML focus-scroll:true"` (2.x) / `focusScroll:true` (4.x) only decides whether the
**restored** focus is scrolled into view (`preventScroll`). It does not move focus anywhere. The
default is `false` (`htmx.config.defaultFocusScroll`). Turn it on when the restored element may
be off screen after the swap (2.4.11: the focused element must not be entirely hidden).

## Disabling the focused control loses focus

`hx-disabled-elt="this"` (2.x) / `hx-disable="this"` (4.x) on the focused submit button: the
browser's focus fixup moves focus to `<body>` the moment it becomes `disabled` (confirmed in
Chromium). htmx's id-based restore then has nothing to restore, because at swap time the active
element is `<body>`.

Choose one:

- Prevent double submits with `hx-sync="this:drop"` on the form instead of disabling the button.
- Keep `hx-disabled-elt`, and make the response set focus explicitly (`autofocus`), as the task list
  in the demo does.
- Use `aria-disabled="true"` + ignore clicks while busy (keeps focus, but you must block the action
  yourself).

## Morph swaps

Morphing (htmx 4.x `innerMorph`/`outerMorph`; htmx 2.x via the idiomorph extension) updates nodes
in place, so the focused element usually survives. Prefer it for lists that refresh while the
user is interacting with them. It still needs stable `id`s to match nodes.

## Keep the focused element visible (2.4.11)

Sticky headers, cookie bars and toast stacks can cover the element that just received focus.
Reserve the space with `scroll-padding`:

```css
html { scroll-padding-block-start: 5rem; scroll-padding-block-end: 10rem; }
```

## Focus must be visible (2.4.7)

Never remove the outline without a replacement. Programmatically focused headings and
containers (`tabindex="-1"`) should show focus too, otherwise sighted keyboard users cannot see
where they landed.

```css
:focus-visible, [tabindex="-1"]:focus { outline: 3px solid #1d4ed8; outline-offset: 2px; }
```

## Sources

- htmx 2 hx-swap, "Focus scroll": https://htmx.org/attributes/hx-swap/
- htmx 2 hx-disabled-elt: https://htmx.org/attributes/hx-disabled-elt/
- htmx 2 hx-sync: https://htmx.org/attributes/hx-sync/
- htmx 4 hx-swap (`focusScroll`, `innerMorph`, `outerMorph`): https://four.htmx.org/reference/attributes/hx-swap
- htmx 4 renames (`hx-disabled-elt` to `hx-disable`): https://four.htmx.org/docs/whats-new-in-htmx-4
- WCAG 2.2 Understanding 2.4.3 Focus Order: https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html
- WCAG 2.2 Understanding 2.4.7 Focus Visible: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
- WCAG 2.2 Understanding 2.4.11 Focus Not Obscured (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
- Source checked: focus restore and `[autofocus]` handling in `dist/htmx.js` of htmx.org@2.0.11 and @4.0.2.
