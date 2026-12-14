# Live regions and status messages (WCAG 4.1.3)

A status message (result count, "saved", "3 errors") must reach screen reader users **without
moving focus**. That is what `role="status"` (polite), `role="alert"` (assertive) and
`aria-live` are for.

## Rule 1: the region exists before the swap

Screen readers watch live regions that were already in the accessibility tree. A region that
arrives inside the swapped HTML is usually **not** announced (`role="alert"` is the partial
exception, see MDN). So:

- Render every live region in the initial page, empty.
- Responses change the region's **content**, never replace the region element itself.

```html
<!-- In the page from the start -->
<p id="search-status" role="status"></p>
<div id="order-results"></div>
```

```html
<!-- Response to hx-get="/orders?q=ada" hx-target="#order-results" -->
<ul>...</ul>
<p id="search-status" hx-swap-oob="innerHTML">2 orders found for "ada".</p>
```

`hx-swap-oob="innerHTML"` puts the content *inside* the existing `#search-status`. Do **not**
use `hx-swap-oob="true"` (= `outerHTML`) on a live region: it replaces the element, and the new
element is a fresh, unregistered region. Same for the main swap: do not put `aria-live` on an
element you swap with `outerHTML`.

The same OOB syntax works in htmx 2.x and 4.x (the element's `id` names the target).

## Rule 2: pick the politeness by urgency

| Use | Markup | Notes |
|---|---|---|
| Result counts, "Saved", progress | `role="status"` | Implicit `aria-live="polite"` and `aria-atomic="true"` (whole region is re-read) |
| Toast stack (many messages) | `role="status" aria-atomic="false"` | Only the added toast is read |
| Blocking error the user must act on now | `role="alert"` | Assertive, interrupts. Use rarely |
| Field validation | none: associate with `aria-describedby` and move focus (see `server-validation.md`) | Do not make every field error a live region |

## Rule 3: announce outcomes, not mechanics

- Announce the result ("5 contacts"), not "loading...", unless the operation takes long enough
  that silence is confusing (more than ~1 to 2 seconds).
- Same text twice may not be re-announced. If a repeat matters, vary it ("Saved at 14:02").
- Keep it short. A live region is read in one go and cannot be navigated.
- Do not announce what focus already conveys: if you move focus to a new heading, its text is read.

## Rule 4: keep visual and announced text consistent

If the region is visually hidden (`.visually-hidden`), make sure sighted users still see the
same information somewhere (the list itself, a visible count).

## Alpine-only updates

When Alpine (not htmx) changes the message, the rule is identical: the element with
`role="status"` is static, and `x-text` changes its content.

```html
<p role="status" x-text="message"></p>
```

Do not toggle the region itself with `x-if`; `x-show` on the region is fine only if it is shown
**before** the text changes.

## Sources

- WCAG 2.2 Understanding 4.1.3 Status Messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- MDN, ARIA live regions ("Establish the live region before updating its content... include them in the initial markup"): https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- WAI-ARIA 1.2, `status` role (implicit `aria-live=polite`, `aria-atomic=true`): https://www.w3.org/TR/wai-aria-1.2/#status
- htmx 2 hx-swap-oob: https://htmx.org/attributes/hx-swap-oob/
- htmx 4 docs, "Out-of-Band Swaps": https://four.htmx.org/docs.md
