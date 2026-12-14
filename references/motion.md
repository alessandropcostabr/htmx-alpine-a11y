# Motion: transitions, view transitions, `prefers-reduced-motion`

WCAG 2.3.3 Animation from Interactions is **Level AAA**, so not required for AA. It is cheap to
meet and motion triggered by interaction causes real harm (vestibular disorders: dizziness,
nausea). Treat it as the default here.

## Rules

1. Any non-essential animation triggered by an interaction can be turned off. The standard way:
   honor `prefers-reduced-motion: reduce`.
2. Keep swap animations short (htmx 4 docs suggest under ~100 ms) and never make content wait
   for an animation to be usable.
3. Reduced motion means **no movement**; a fade or an instant change is fine.
4. Loading spinners still need a static fallback (text) when animation is off.

## Global CSS

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) { animation: none !important; }
}
```

The `!important` stylesheet rules also beat inline `transition` styles, which is what Alpine's
`x-transition` writes, so Alpine transitions are covered too.

## htmx view transitions

```html
<a href="/pages/reports" hx-get="/pages/reports" hx-target="#page-region"
   hx-swap="outerHTML transition:true" hx-push-url="true">Reports</a>
```

- Per swap with `transition:true` (2.x and 4.x).
- Globally: `htmx.config.globalViewTransitions = true` (2.x), `htmx.config.transitions = true` (4.x).
  If you enable it globally, make it conditional:

```js
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
htmx.config.globalViewTransitions = !reduce.matches;   // 4.x: htmx.config.transitions
reduce.addEventListener('change', () => { htmx.config.globalViewTransitions = !reduce.matches; });
```

- The browser's default view transition is a 250 ms cross-fade; htmx 4 docs call it a bad default
  for swaps. Shorten it:

```css
::view-transition-old(root), ::view-transition-new(root) { animation-duration: 120ms; }
```

## htmx settle classes

htmx adds `htmx-added`, `htmx-settling`, `htmx-swapping` during swaps so you can write CSS
transitions. Wrap anything that moves (translate, scale) in
`@media (prefers-reduced-motion: no-preference) { ... }` instead of opting out after the fact.

## Alpine `x-transition`

```html
<div x-show="open" x-transition.opacity>...</div>           <!-- fade only: OK for most users -->
<div x-show="open" x-transition.scale.origin.top>...</div>  <!-- movement: covered by the CSS above -->
```

During a leave transition the element is still displayed and in the accessibility tree until the
transition ends; keep durations short so screen readers do not read content that is "closing".

## Scrolling

`scroll-behavior: smooth`, `hx-swap="show:top"`, `scrollIntoView({behavior: 'smooth'})` all move
the viewport. Use `behavior: 'auto'` under reduced motion (the global CSS handles the CSS property;
JavaScript calls must check `matchMedia` themselves).

## Sources

- WCAG 2.2 Understanding 2.3.3 Animation from Interactions: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- MDN `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- htmx 2 hx-swap (`transition`, `globalViewTransitions`): https://htmx.org/attributes/hx-swap/
- htmx 4 docs, "Swapping Animations", "View Transitions": https://four.htmx.org/docs.md
- htmx 4 config rename (`globalViewTransitions` to `transitions`): https://four.htmx.org/docs/whats-new-in-htmx-4
- Alpine `x-transition`: https://alpinejs.dev/directives/transition
