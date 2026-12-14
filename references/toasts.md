# Toasts / notifications (WCAG 4.1.3, 2.2.1, 2.4.11, 2.5.8)

A toast confirms an outcome ("Contact added", "Task deleted") without interrupting. Rules:

1. **The container is a live region present from page load**, empty. Toasts are appended into it.
2. **Never move focus to a toast.** It is a status message (4.1.3): announced, not focused.
3. **Enough time.** Auto-dismiss only non-critical messages, after several seconds, pausing while
   hovered or focused. Errors and anything with an action stay until dismissed (2.2.1).
4. **Dismissible** with a real button, target at least 24x24 CSS px (2.5.8).
5. **Never cover the focused element** (2.4.11): reserve space with `scroll-padding`.
6. **The information also exists elsewhere** when it matters (the new row is in the list).

## Container

```html
<!-- End of <body>, in the initial page. role=status implies aria-atomic=true;
     set it to false so only the newly added toast is read, not the whole stack. -->
<div id="toasts" class="toasts" role="status" aria-atomic="false"></div>
```

For errors that need immediate attention, use a separate `role="alert"` container rather than
upgrading the whole stack to assertive.

## Server side: append with an out-of-band swap

```html
<!-- Anywhere in any htmx response -->
<div id="toasts" hx-swap-oob="beforeend">
  <div class="toast" x-data="toast(8000)"
       @mouseenter="pause()" @mouseleave="resume()" @focusin="pause()" @focusout="resume()">
    <p>Contact Ada Example added.</p>
    <button type="button" class="toast-close" @click="dismiss()">Dismiss</button>
  </div>
</div>
```

`hx-swap-oob="beforeend"` with the container's `id` appends the inner content (same syntax in
2.x and 4.x). For a response whose only job is the toast, put `hx-swap="none"` on the trigger.

Alternative without OOB markup: an `HX-Trigger: {"toast": "Contact added."}` response header and
a client listener that appends the toast. Same container rules apply.

## Client side: an Alpine component

Alpine initializes the `x-data` inside the swapped HTML automatically (MutationObserver), so the
server can send a component; no `Alpine.initTree()` call is needed.

```js
document.addEventListener('alpine:init', () => {
  // timeoutMs = 0: stays until dismissed (errors, messages with actions).
  Alpine.data('toast', (timeoutMs) => ({
    remaining: timeoutMs,
    startedAt: 0,
    timer: null,
    init() { this.resume(); },
    destroy() { clearTimeout(this.timer); },
    pause() {
      if (!this.timer) return;
      clearTimeout(this.timer);
      this.timer = null;
      this.remaining -= Date.now() - this.startedAt;
    },
    resume() {
      if (!timeoutMs || this.timer) return;
      this.startedAt = Date.now();
      this.timer = setTimeout(() => this.dismiss(), Math.max(this.remaining, 1000));
    },
    dismiss() {
      const hadFocus = this.$root.contains(document.activeElement);
      this.$root.remove();
      // Removing the focused Dismiss button would drop focus to <body>.
      if (hadFocus) document.getElementById('main').focus();
    }
  }));
});
```

How long is "enough"? WCAG does not give a number for status messages. Rough guide: at least 5
seconds plus about 1 second per 10 words, paused on hover and focus. If users must read or act on
it, do not auto-dismiss.

## Styling

```css
html { scroll-padding-block-end: 10rem; }   /* keeps focused elements clear of the stack */
.toasts { position: fixed; right: 1rem; bottom: 1rem; display: flex; flex-direction: column; gap: .5rem; }
.toast-close { min-width: 44px; min-height: 44px; }
@media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
```

Check contrast of the text (4.5:1) and of the focus ring against the toast background (3:1);
on a dark toast the default blue ring usually fails, use a light one.

## Errors from htmx itself

When a request fails (network, 5xx not swapped), tell the user:

```js
// htmx 2.x
document.addEventListener('htmx:responseError', () => showErrorToast('Could not save. Try again.'));
document.addEventListener('htmx:sendError', () => showErrorToast('No connection. Check your network and try again.'));
// htmx 4.x
document.addEventListener('htmx:response:error', () => showErrorToast('Could not save. Try again.'));
document.addEventListener('htmx:error', () => showErrorToast('No connection. Check your network and try again.'));
```

`showErrorToast` appends to a `role="alert"` container with no auto-dismiss.

## Sources

- WCAG 2.2 Understanding 4.1.3 Status Messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- WCAG 2.2 Understanding 2.2.1 Timing Adjustable: https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html
- WCAG 2.2 Understanding 2.4.11 Focus Not Obscured (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
- WCAG 2.2 Understanding 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- WCAG 2.2 Understanding 1.4.11 Non-text Contrast: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- MDN, ARIA live regions: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- htmx 2 hx-swap-oob: https://htmx.org/attributes/hx-swap-oob/
- htmx 2 events (`htmx:responseError`, `htmx:sendError`): https://htmx.org/events/
- htmx 4 event renames: https://four.htmx.org/docs/whats-new-in-htmx-4
- Alpine `Alpine.data()` (`init`, `destroy`, parameters): https://alpinejs.dev/globals/alpine-data
