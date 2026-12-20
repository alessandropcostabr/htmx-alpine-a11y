# Menu button (APG Menu Button + Menu patterns)

Use a menu button for a list of **actions** ("Duplicate", "Archive", "Export"). For a list of
**links** (site navigation), APG's disclosure navigation pattern is simpler and usually better:
a disclosure button that shows a plain list of links, no `role="menu"`.

Keyboard (APG):

| Focus on | Key | Action |
|---|---|---|
| Button | Enter / Space | Open, focus first item |
| Button | Down Arrow (optional) | Open, focus first item |
| Button | Up Arrow (optional) | Open, focus last item |
| Menu | Down / Up Arrow | Next / previous item (wrapping is optional) |
| Menu | Home / End | First / last item |
| Menu | Enter | Activate item and close the menu |
| Menu | Escape | Close, focus back on the button |
| Menu | Tab | Close; focus moves on normally |
| Menu | Printable character (optional) | Next item starting with that character |

Roles and states: button with `aria-haspopup="menu"` (or `true`), `aria-expanded`, optional
`aria-controls`; the list has `role="menu"`; items `role="menuitem"` and `tabindex="-1"`
(focus is moved with `element.focus()`); wrapping `<li>` get `role="none"`.

## Alpine implementation

```html
<div class="menu-wrap" x-data="menuButton" @click.outside="close(false)">
  <button type="button" id="actions-button" x-ref="button"
          aria-haspopup="menu" aria-controls="actions-menu" aria-expanded="false"
          :aria-expanded="open" @click="open ? close(true) : show(false)"
          @keydown="onButtonKeydown($event)">Order actions</button>
  <ul id="actions-menu" role="menu" aria-labelledby="actions-button" x-ref="menu"
      x-show="open" x-cloak @keydown="onMenuKeydown($event)">
    <li role="none"><button type="button" role="menuitem" tabindex="-1"
        hx-post="/orders/A-1001/duplicate" hx-swap="none" @click="close(true)">Duplicate</button></li>
    <li role="none"><button type="button" role="menuitem" tabindex="-1"
        hx-post="/orders/A-1001/archive" hx-swap="none" @click="close(true)">Archive</button></li>
  </ul>
</div>
```

```js
document.addEventListener('alpine:init', () => {
  Alpine.data('menuButton', () => ({
    open: false,
    items() { return Array.from(this.$refs.menu.querySelectorAll('[role="menuitem"]')); },
    show(focusLast) {
      this.open = true;
      // $nextTick runs after Alpine has applied x-show, so the item is focusable.
      this.$nextTick(() => {
        const items = this.items();
        items[focusLast ? items.length - 1 : 0].focus();
      });
    },
    close(returnFocus) {
      if (!this.open) return;
      this.open = false;
      if (returnFocus) this.$refs.button.focus();
    },
    onButtonKeydown(event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.show(event.key === 'ArrowUp');
      }
    },
    onMenuKeydown(event) {
      const items = this.items();
      const i = items.indexOf(document.activeElement);
      const last = items.length - 1;
      if (event.key === 'Escape') { event.preventDefault(); this.close(true); return; }
      if (event.key === 'Tab') { this.close(false); return; }
      const moves = { ArrowDown: i === last ? 0 : i + 1, ArrowUp: i <= 0 ? last : i - 1, Home: 0, End: last };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      items[moves[event.key]].focus();
    }
  }));
});
```

Why each detail:

- **Focus timing.** Focus the item inside `$nextTick`, after `x-show` has displayed the menu;
  calling `.focus()` on a `display:none` element does nothing. The move is asynchronous, so
  automated tests must wait for focus (poll) instead of reading `document.activeElement` right
  after the key press.
- **`@click.outside` on the wrapper**, which contains the button: the opening click is inside,
  so it does not immediately close the menu. Never put `@click.outside` on the menu alone.
- **Items are `<button>`s**, so Enter and Space activate them natively and htmx sees a click.
  `hx-swap="none"`: the response only carries out-of-band content (a toast). See `toasts.md`.
- **After activation focus returns to the button**, which still exists. If the action removes
  the button's context (for example "Delete" removes the row), decide focus like any deletion
  (`focus-after-swap.md`).
- **An item that opens a modal** disappears with the menu, so it cannot be the modal's return
  target: focusing a `display:none` element does nothing and focus ends on `<body>`. Move focus to
  the menu button before opening the modal, or pass the button, not the item, as the opener.
- **An item that replaces the row's content** (an inline confirmation, a date field) must move
  focus to what appeared, and back to the menu button on cancel.
- Type-ahead (printable characters) is optional in APG and omitted here.

## Sources

- APG Menu Button pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
- APG Menu and Menubar pattern (keyboard inside the menu): https://www.w3.org/WAI/ARIA/apg/patterns/menubar/
- APG Disclosure pattern (navigation menus): https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/
- Alpine `$nextTick`: https://alpinejs.dev/magics/nextTick
- Alpine `x-on` (`.outside`): https://alpinejs.dev/directives/on
- Alpine `x-show`: https://alpinejs.dev/directives/show
- Verified by `examples/keyboard-test.js` (Enter, ArrowUp wrap, Escape, item activation via htmx).
