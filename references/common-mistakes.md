# Common mistakes (and the fix)

## Clickable `div` / `span`

```html
<!-- Wrong: no role, not focusable, no Enter/Space, not announced as a control -->
<div class="row" hx-get="/contacts/7" hx-target="#detail">Ada Example</div>
<span @click="open = !open">More</span>

<!-- Right -->
<a href="/contacts/7" hx-get="/contacts/7" hx-target="#detail">Ada Example</a>   <!-- goes somewhere -->
<button type="button" @click="open = !open" :aria-expanded="open">More</button>  <!-- does something -->
```

`role="button" tabindex="0"` plus key handlers is a worse copy of `<button>`. Links navigate,
buttons act. `<a href="#" @click.prevent>` is a button pretending to be a link.

## `x-show` versus `x-if`, and hiding that does not hide

`x-show` sets inline `display:none`: the content leaves the accessibility tree too, which is right
for a menu or disclosure. Problems come from the cases where content **should** leave the tree but
does not, or should not stay in the DOM at all:

- **Hidden with CSS that does not affect the accessibility tree.** `opacity:0`, `transform`,
  `height:0`, off-screen positioning or a `:class="{ 'is-hidden': !open }"` that only fades: the
  content is invisible but still read and focusable. Use `x-show`, `hidden`, or
  `visibility:hidden`.
- **A class with `display: ... !important` beats `x-show`** (it writes `display:none` without
  `!important`). The element stays visible and readable while the state says hidden. Use
  `x-show.important` or remove the conflicting class.
- **A class that hides by default** (`display:none` in CSS): `x-show` only removes its own inline
  style, so the element never appears. Use a class that does not hide.
- **Content that must not exist** while hidden: form fields that must not submit, duplicate ids,
  a second `<h1>`, expensive subtrees. `x-show` keeps them in the DOM (hidden `required` fields
  can also block native validation). Use `x-if` (on a `<template>`), which removes them.
- **Before Alpine starts**, `x-show="false"` content is visible and read unless it has `x-cloak`.
- **Leave transitions**: during `x-transition` the element is still displayed; keep it short.

## Inheritance that silently changes in htmx 4

```html
<!-- Works in 2.x, in 4.x the buttons ignore hx-target and swap into themselves -->
<section hx-target="#results" hx-swap="innerHTML">
  <button hx-get="/contacts?page=2">Next</button>
</section>
```

Put `hx-target`/`hx-swap` on the requesting element, or write `hx-target:inherited="#results"`
in 4.x. Same for `hx-boost`, `hx-confirm`, `hx-indicator`, `hx-include`.

## `outerHTML` destroying the focused element

```html
<!-- Wrong: the focused input is replaced; no id, so htmx cannot restore focus -->
<input name="q" hx-get="/contacts" hx-trigger="input delay:300ms" hx-target="closest form" hx-swap="outerHTML">
```

Fixes, in order of preference: target only the results (`hx-target="#results"`), keep a stable
`id` on every re-rendered control, use a morph swap, or put `autofocus` in the response. See
`focus-after-swap.md`.

## Live region inside the swapped content

A `role="status"` element that arrives with the response, or that is replaced by `outerHTML` /
`hx-swap-oob="true"`, is usually not announced. Keep it in the page and swap its `innerHTML`.

## Error responses that vanish (2.x) or take over (4.x)

- 2.x: a 422 with validation errors is dropped silently unless `responseHandling` swaps it; a 500
  leaves a spinner and no message unless you listen to `htmx:responseError`.
- 4.x: a 500 HTML page is swapped into your target. Use `hx-status:5xx="swap:none"` + an error
  toast, or return a fragment designed for the target.
- 2.x with a global `beforeSwap` listener that forces `shouldSwap`: behaves like 4.x, but
  `htmx:responseError` does not fire and `detail.successful` is `true`. See `htmx-2-vs-4.md`, section 2.

## Disabling the focused button

`hx-disabled-elt="this"` (2.x) / `hx-disable="this"` (4.x) on the focused submit button sends focus
to `<body>`. Use `hx-sync="this:drop"` or set focus explicitly in the response.

## `@click.outside` on a modal or menu panel

The opening click is outside the panel, so the panel closes in the same event and the trigger
looks dead. Put `@click.outside` on a wrapper that contains the trigger (menus), or use
`@click.self` on the backdrop (modals).

## Modal outside the `x-data` scope

Alpine processes directives only inside an element with `x-data`. A modal placed after the
component's closing tag never gets its `x-show`/`x-cloak`, and appears open on page load.

## `@htmx:afterSwap` on an Alpine element (htmx 2.x)

HTML lowercases attribute names, so the listener waits for `htmx:afterswap`. Use
`@htmx:after-swap`.

## Placeholder as label, icon-only buttons

`placeholder` disappears while typing and is not a label. Icon-only buttons need an accessible
name (`aria-label` or visually hidden text), and the name should contain the visible text if
there is any (2.5.3 Label in Name).

## Generic accessible names in lists

Ten buttons all called "Delete" are indistinguishable in a screen reader's controls list. Add
the item: `Delete<span class="visually-hidden"> Review pull request</span>`.

## Tiny targets

Icon buttons, close "x", toast dismiss: at least 24x24 CSS px or enough spacing (2.5.8). 44x44
is a comfortable default.

## Sources

- htmx 2 docs (accessibility notes, response handling): https://htmx.org/docs/
- htmx 4 docs and migration notes: https://four.htmx.org/docs.md , https://four.htmx.org/docs/whats-new-in-htmx-4
- Alpine `x-show` (`.important`): https://alpinejs.dev/directives/show
- Alpine `x-if`: https://alpinejs.dev/directives/if
- Alpine `x-on` (`.outside`, `.self`): https://alpinejs.dev/directives/on
- WCAG 2.2 Understanding 4.1.2 Name, Role, Value: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
- WCAG 2.2 Understanding 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
