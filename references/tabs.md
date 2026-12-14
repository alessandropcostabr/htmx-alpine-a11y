# Tabs (APG Tabs pattern)

Keyboard (APG, horizontal tab list):

| Key | Action |
|---|---|
| Tab | Into the tab list: focus the **active** tab. Out of it: to the active panel (or its first focusable) |
| Right / Left Arrow | Next / previous tab, wrapping |
| Home / End | First / last tab (optional in APG, cheap to add) |
| Enter / Space | Activate the focused tab (manual activation only) |

Roles and states: `role="tablist"` (named by `aria-label` or `aria-labelledby`), `role="tab"`
with `aria-selected` and `aria-controls`, `role="tabpanel"` with `aria-labelledby` pointing back
at its tab. Only the active tab has `tabindex="0"` (roving tabindex); the others `-1`. A panel
without focusable content gets `tabindex="0"`.

## Automatic or manual activation

APG recommends **automatic** activation (arrow moves focus *and* shows the panel) only when the
panel appears without noticeable latency. Panels fetched with `hx-get` on demand have latency:
use **manual** activation (arrows move focus, Enter/Space activates) or preload the panels.

## Alpine, automatic activation (panels in the page)

```html
<div x-data="tabs">
  <div role="tablist" aria-label="Order A-1001 details" @keydown="onKeydown($event)">
    <button type="button" role="tab" id="tab-summary" aria-controls="panel-summary"
            aria-selected="true" tabindex="0"
            :aria-selected="active === 'tab-summary'" :tabindex="active === 'tab-summary' ? 0 : -1"
            @click="select($el)">Summary</button>
    <button type="button" role="tab" id="tab-shipping" aria-controls="panel-shipping"
            aria-selected="false" tabindex="-1"
            :aria-selected="active === 'tab-shipping'" :tabindex="active === 'tab-shipping' ? 0 : -1"
            @click="select($el)">Shipping</button>
  </div>
  <div role="tabpanel" id="panel-summary" aria-labelledby="tab-summary" tabindex="0"
       x-show="active === 'tab-summary'">...</div>
  <div role="tabpanel" id="panel-shipping" aria-labelledby="tab-shipping" tabindex="0"
       x-show="active === 'tab-shipping'" x-cloak>...</div>
</div>
```

```js
document.addEventListener('alpine:init', () => {
  Alpine.data('tabs', () => ({
    active: '',
    init() {
      const selected = this.$root.querySelector('[role="tab"][aria-selected="true"]');
      this.active = selected ? selected.id : '';
    },
    select(tab) { this.active = tab.id; },
    onKeydown(event) {
      const tabs = Array.from(this.$root.querySelectorAll('[role="tab"]'));
      const i = tabs.indexOf(event.target);
      if (i === -1) return;
      const last = tabs.length - 1;
      const moves = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      tabs[moves[event.key]].focus();
      this.select(tabs[moves[event.key]]);   // remove this line for manual activation
    }
  }));
});
```

Notes:

- Server-render the initial `aria-selected`/`tabindex` so the markup is right before Alpine runs.
- Do not handle Up/Down in a horizontal tab list: they must keep scrolling the page. For
  `aria-orientation="vertical"`, map Down/Up instead of Right/Left.
- Alpine applies `x-show` asynchronously after the state change; automated tests should wait
  for the panel to become visible instead of sampling once.
- Tabs need JavaScript to make sense. If the content must be reachable without JavaScript,
  render the sections with headings and enhance them into tabs.

## Panels loaded with htmx (manual activation)

```html
<button type="button" role="tab" id="tab-history" aria-controls="panel-history"
        aria-selected="false" tabindex="-1"
        :aria-selected="active === 'tab-history'" :tabindex="active === 'tab-history' ? 0 : -1"
        @click="select($el)"
        hx-get="/orders/A-1001/history" hx-target="#panel-history" hx-swap="innerHTML"
        hx-trigger="click once">History</button>

<div role="tabpanel" id="panel-history" aria-labelledby="tab-history" tabindex="0"
     x-show="active === 'tab-history'" x-cloak>
  <p>Loading history...</p>
</div>
```

- Arrow keys move focus only (drop the `select` call in `onKeydown`); Enter/Space fire `click`
  on the `<button>`, which selects and fetches.
- Keep the panel element and swap its **content** (`innerHTML`), so `aria-controls` and
  `aria-labelledby` stay valid.
- Focus stays on the tab. Do not move focus into the panel when it loads.

## Sources

- APG Tabs pattern (keyboard, roles, "Deciding When to Make Selection Automatically Follow Focus"): https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
- Alpine `x-show`: https://alpinejs.dev/directives/show
- Alpine `Alpine.data()`: https://alpinejs.dev/globals/alpine-data
- htmx 2 `hx-trigger`: https://htmx.org/attributes/hx-trigger/
- Verified by `examples/keyboard-test.js` (arrows, Home/End, wrap, roving tabindex, Tab to panel).
