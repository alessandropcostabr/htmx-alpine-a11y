# Alpine + htmx together

## Alpine initializes swapped-in content by itself

Alpine starts a `MutationObserver` on `document` (`subtree`, `childList`, `attributes`) and
calls `initTree` on every added element (`lifecycle.js`: `onElAdded(el => initTree(el, walk))`).
So when htmx swaps in HTML that contains `x-data`, `@click`, `x-show`, Alpine wires it up and
cleans up removed components (`destroy()` runs). **You do not need `Alpine.initTree()` after an
htmx swap.** The demo's toasts are server-rendered `x-data` components arriving by out-of-band
swap, and they work without any init call (verified by `examples/keyboard-test.js`).

When you **do** need `Alpine.initTree(el)` (or a different approach):

- Content inserted into a **shadow root**: the observer watches `document`, and a
  `MutationObserver` does not see inside shadow trees.
- Content inserted inside an `Alpine.mutateDom()` callback: Alpine stops observing for its
  duration (by design).
- Content added **before** Alpine starts does not need it either: `Alpine.start()` scans the page.

The Alpine docs do not describe this mechanism; it is in the source (links below). htmx 4 docs
say the two libraries "play together very well" out of the box and offer an optional
`hx-alpine-compat` extension for corner cases: it defers Alpine's observer until htmx's settle
phase ends (so components never init against an intermediate DOM), carries Alpine state across
`innerMorph`/`outerMorph`, and tolerates Alpine-bound `:id`s during morphing.

## Triggering an htmx request from `init()`

A container with a custom trigger (`hx-trigger="orders:ready"`) only listens once htmx has processed
it, and htmx 2.x processes the page on `DOMContentLoaded`. If Alpine runs `init()` first, the event is
lost: no request, no error, the list stays on "Loading...". It is a race, so it may only show on
some pages or machines. Process the container first; doing it again does not duplicate the request:

```js
init() {
  this.$nextTick(() => {
    htmx.process(this.$refs.list);
    htmx.trigger(this.$refs.list, 'orders:ready');
  });
}
```

## Listening to htmx events from Alpine

```html
<!-- htmx 2.x: use the kebab-case copy htmx also dispatches (attribute names are lowercased) -->
<div x-data="{ busy: false }"
     @htmx:before-request="busy = true" @htmx:after-request="busy = false" :aria-busy="busy">

<!-- htmx 4.x: event names have no capitals -->
<div x-data="{ busy: false }"
     @htmx:before:request="busy = true" @htmx:finally:request="busy = false" :aria-busy="busy">
```

`@htmx:afterSwap` does **not** work in 2.x: HTML lowercases attribute names, so Alpine listens for
`htmx:afterswap`, which never fires. Use the kebab-case form `@htmx:after-swap`.

## Who owns which attribute

Let one library own each attribute. Problems appear when both write the same one:

- htmx's settle step copies some attributes (`attributesToSettle`: `class`, `style`, `width`,
  `height` in 2.x) from the
  old element to a new element with the **same id**, then restores the new values. That can briefly
  or permanently fight `x-show` (which writes `style`) on elements with stable ids inside the swap.
  If a swapped element's visibility is Alpine state, toggle `hidden` (`:hidden="!open"`) or a class
  instead of `x-show`, or keep that element outside the swapped region.
- Do not bind `:id` dynamically on elements htmx needs to match (focus restore, OOB, morph).
- Server-render the initial ARIA state; let Alpine update it after.

## Stable ids in Alpine-rendered markup: `x-id` / `$id`

Repeated components need unique ids for `for`/`id`, `aria-controls`, `aria-describedby`.

```html
<div x-data x-id="['contact-field']">
  <label :for="$id('contact-field')">Name</label>
  <input :id="$id('contact-field')" name="name">
</div>
```

For **server-rendered** fragments, generate ids on the server from the record id
(`task-7-delete`) instead: htmx's focus restore and OOB swaps need ids that are identical before
and after the swap, which `$id` does not guarantee across re-renders.

## `$nextTick` and focus

Alpine applies DOM updates (`x-show`, `:aria-expanded`) after the state change, asynchronously.
Focus an element that has just been revealed inside `$nextTick`:

```js
open() {
  this.isOpen = true;
  this.$nextTick(() => this.$refs.firstField.focus());
}
```

In tests, wait for focus or visibility (poll) instead of checking once right after the event.

## `$refs` after the triggering element is gone

`this.$refs` is resolved from the component that owns the expression. In a handler fired by an
element that the same handler removes (a list item button that closes the list), the ref lookup can
fail silently. Use `document.getElementById()` with a stable id for the focus target in that case.

## Sources

- Alpine source, MutationObserver on `document`: https://github.com/alpinejs/alpine/blob/main/packages/alpinejs/src/mutation.js
- Alpine source, `start()` and `onElAdded(el => initTree(el))`: https://github.com/alpinejs/alpine/blob/main/packages/alpinejs/src/lifecycle.js
- htmx 4 docs, "Alpine.js Support": https://four.htmx.org/docs.md
- htmx 4 `hx-alpine-compat` extension: https://four.htmx.org/extensions/hx-alpine-compat
- htmx 2 events (kebab-case copies): https://htmx.org/events/
- Alpine `x-on`: https://alpinejs.dev/directives/on
- Alpine `x-id`: https://alpinejs.dev/directives/id and `$id`: https://alpinejs.dev/magics/id
- Alpine `$nextTick`: https://alpinejs.dev/magics/nextTick
- htmx 2 config (`attributesToSettle`): https://htmx.org/reference/
