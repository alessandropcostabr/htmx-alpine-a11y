# Disclosure (show/hide) and accordion

APG Disclosure: a button that shows or hides a section. Enter and Space toggle. The button has
`aria-expanded` (`true`/`false`) and optionally `aria-controls` pointing at the section.

## First choice: `<details>` / `<summary>`

No JavaScript, no ARIA, works before any script loads, and the browser exposes the expanded
state. Use it unless you need something it cannot do.

```html
<details>
  <summary>Gift message</summary>
  <p>Happy birthday!</p>
</details>
```

Exclusive accordion (only one open at a time): give the `<details>` elements the same `name`
attribute (`<details name="faq">`), supported in current browsers; without support they just
stop being exclusive.

## Alpine disclosure

```html
<div x-data="{ open: false }">
  <button type="button" aria-expanded="false" aria-controls="shipping-address"
          :aria-expanded="open" @click="open = !open">Shipping address</button>
  <div id="shipping-address" x-show="open" x-cloak>
    <p>1 Example Street, Sample City</p>
  </div>
</div>
```

- Render `aria-expanded="false"` in the HTML too, so the state is right before Alpine starts.
- `:aria-expanded="open"` is safe with a boolean: Alpine keeps `"false"` for `aria-expanded`,
  `aria-pressed`, `aria-checked` and `aria-selected` (it removes other attributes on `false`).
- Use a real `<button type="button">`. Not a `div` with `@click`, not an `<a href="#">`.
- The button label does not change between states; `aria-expanded` carries the state. If you add
  an arrow icon, make it decorative (`aria-hidden="true"`).
- `x-show` sets `display:none`, which removes the content from the accessibility tree: correct
  for a disclosure. Prefer `x-show` over `x-if` here so the content is in the DOM for find-in-page
  and for `aria-controls`.

## Content loaded on first open (htmx)

```html
<div x-data="{ open: false }">
  <button type="button" aria-expanded="false" aria-controls="order-history"
          :aria-expanded="open" @click="open = !open"
          hx-get="/orders/A-1001/history" hx-target="#order-history" hx-trigger="click once">
    Order history
  </button>
  <div id="order-history" x-show="open" x-cloak><p>Loading...</p></div>
</div>
```

`hx-trigger="click once"` fetches only the first time; later clicks just toggle. Focus stays on
the button (nothing it contains is replaced). If loading is slow, a status message ("History
loaded") is optional; the user is already where the content appears.

## Accordion (a group of disclosures)

An accordion is a set of disclosure buttons, each inside a heading:

```html
<h3><button type="button" aria-expanded="false" aria-controls="faq-1" ...>Shipping times</button></h3>
<div id="faq-1" role="region" aria-labelledby="..." x-show="...">...</div>
```

APG's accordion pattern adds optional arrow-key navigation between headers; Tab alone is
acceptable. `role="region"` is only worth it for a few large panels (it adds a landmark per
panel).

## Sources

- APG Disclosure pattern: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/
- Alpine `x-show`: https://alpinejs.dev/directives/show
- Alpine `x-bind` (boolean attribute handling): https://alpinejs.dev/directives/bind
- htmx 2 `hx-trigger` (`once` modifier): https://htmx.org/attributes/hx-trigger/
- Source checked: Alpine 3.17.6 `attributeShouldntBePreservedIfFalsy`.
