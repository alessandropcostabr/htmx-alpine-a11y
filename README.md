# htmx-alpine-a11y

An open [Agent Skill](https://agentskills.io/specification) that teaches coding agents to build
accessible (WCAG 2.2 AA) server-rendered interfaces with **htmx** (2.x and 4.x) and
**Alpine.js** 3.

It focuses on the problems htmx and Alpine introduce on top of ordinary HTML accessibility:

- focus lost when a swap removes the focused element;
- status changes nobody announces (live regions created after the change or replaced by the swap);
- loading states, double submits and `aria-busy`;
- server-side validation errors (HTTP 422) with `aria-invalid`, `aria-describedby`, an error
  summary and focus;
- modal dialogs (native `<dialog>` first, Alpine `x-trap` as the alternative), disclosures, tabs,
  menu buttons and autocomplete, following the WAI-ARIA Authoring Practices;
- toasts, `hx-push-url`/`hx-boost` navigation, reduced motion, progressive enhancement;
- the htmx 2 to 4 differences that change accessibility (explicit inheritance, error responses
  swapped by default, renamed events and attributes).

Every pattern was checked against the primary sources (htmx.org, four.htmx.org, alpinejs.dev,
the WAI-ARIA APG, WCAG 2.2 Understanding documents, the HTML Standard) and, where the docs were
silent, against the library source. URLs are listed in each reference file and in
`references/sources.md`.

## Contents

```
SKILL.md                     rules, version table, checklist, index (loaded by the agent)
references/*.md              one file per pattern, with code and sources
examples/demo.html           demo page (htmx 2.0.11 or 4.0.2 + Alpine 3.17.6 from jsDelivr, pinned, with SRI)
examples/server.js           demo server, Node.js standard library only, no dependencies
examples/keyboard-test.js    optional Playwright keyboard test of the demo
```

## Installation

The skill is the directory itself. Copy (or clone) it into the skills folder of your agent,
keeping the directory name `htmx-alpine-a11y` (the spec requires it to match `name`).

Claude Code, personal skills:

```sh
git clone https://github.com/alessandropcostabr/htmx-alpine-a11y ~/.claude/skills/htmx-alpine-a11y
```

Claude Code, project skills (shared with the repository): copy it to `.claude/skills/` in the
project instead. Other agents that support the Agent Skills format: use their skills directory.

The agent loads `SKILL.md` when a task matches its `description` (htmx/Alpine markup, focus,
live regions, modals, validation errors, and so on) and opens the reference files as needed.

## Running the demo

Requires Node.js 18 or newer and network access to jsDelivr (the scripts load from the CDN with
Subresource Integrity).

```sh
node examples/server.js              # http://127.0.0.1:8080
PORT=3000 node examples/server.js
HTMX=4 node examples/server.js       # same page on htmx 4.x (default: 2)
```

Try it with the keyboard only, with a screen reader, with `prefers-reduced-motion` turned on, and
with JavaScript disabled (forms, deletion, search and navigation still work).

The demo server keeps data in memory, binds to 127.0.0.1 and has **no** CSRF protection,
authentication or rate limiting. It is a teaching aid, not a starting point for production code.

### Keyboard test (optional)

`examples/keyboard-test.js` drives the demo in Chromium with Playwright and checks the dialog
(open, initial focus, Tab stays out of the inert page, Escape, focus returned), the tabs (arrows,
Home/End, wrap, roving tabindex), the menu button, the 422 flow, focus after deletion, the toast
component, the live search status, a failed search (500), `hx-push-url` navigation and Back. It runs
the same checks on htmx 2.x and 4.x. Playwright is not a dependency of
this repository; point `NODE_PATH` at an existing installation that has its Chromium downloaded:

```sh
NODE_PATH=/path/to/node_modules node examples/keyboard-test.js          # both versions
HTMX=4 NODE_PATH=/path/to/node_modules node examples/keyboard-test.js   # one version
```

## Scope and limits

- Targets WCAG 2.2 **Level AA**. Some AAA items (2.3.3 Animation from Interactions) are included
  because they are cheap; the rest of AAA is out of scope.
- Covers htmx 2.0.x and 4.x and Alpine.js 3.x. Version-specific details were verified against
  htmx 2.0.11, htmx 4.0.2 and Alpine 3.17.6; re-check after upgrades.
- Not a full accessibility course: general HTML/ARIA topics (headings, landmarks, alt text,
  tables, color contrast theory) are only touched where htmx or Alpine changes the picture.
- The combobox reference deliberately stops at a skeleton and points to the APG example; a
  complete, tested combobox implementation is not included.
- Screen reader behavior varies by browser and version. The patterns follow the specifications
  and the APG; they still need testing with real assistive technology in your context.
- The keyboard test runs in Chromium only.

## License

MIT, see [LICENSE](LICENSE). htmx and Alpine.js are not included in this repository; the demo
loads them from a CDN under their own licenses (0BSD and MIT).
