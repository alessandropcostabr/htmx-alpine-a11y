# Server-side validation errors (WCAG 3.3.1, 3.3.3, 3.3.2, 4.1.2)

The server is the source of truth for validation. The htmx pattern: the form posts, the server
answers **422 Unprocessable Content** with the form re-rendered (values kept, errors marked), and
htmx swaps it in place.

## 1. Make 422 swap

```html
<!-- htmx 2.x: 4xx/5xx are not swapped by default -->
<meta name="htmx-config" content='{"responseHandling":[
  {"code":"204","swap":false},
  {"code":"[23]..","swap":true},
  {"code":"422","swap":true},
  {"code":"[45]..","swap":false,"error":true},
  {"code":"...","swap":true}]}'>
```

htmx 4.x swaps 422 out of the box. If the 422 fragment goes somewhere else than the success
response, say so per status: `hx-status:422="target:#contact-form"`.

Check first whether the project already swaps every error from a global `htmx:beforeSwap` listener
(`htmx-2-vs-4.md`, section 2): 422 then works without `responseHandling`, and so does a 500 page.

Why 422 and not 200: the status tells caches, logs, tests and the no-JS path that the submit
failed. Returning 200 with an error body hides failures.

## 2. The form markup

```html
<form id="contact-form" action="/contacts" method="post"
      hx-post="/contacts" hx-target="this" hx-swap="outerHTML" hx-sync="this:drop">

  <!-- Only when there are errors -->
  <div id="contact-error-summary" class="error-summary" tabindex="-1" autofocus
       aria-labelledby="contact-error-summary-title">
    <h3 id="contact-error-summary-title">There are 2 problems with this form</h3>
    <ul>
      <li><a href="#contact-name">Enter a name between 2 and 80 characters.</a></li>
      <li><a href="#contact-email">Enter an email address like name@example.com.</a></li>
    </ul>
  </div>

  <div class="field">
    <label for="contact-name">Name</label>
    <p id="contact-name-error" class="field-error"><span class="visually-hidden">Error: </span>Enter a name between 2 and 80 characters.</p>
    <input id="contact-name" name="name" autocomplete="name" value=""
           aria-invalid="true" aria-describedby="contact-name-error">
  </div>

  <div class="field">
    <label for="contact-email">Email</label>
    <p id="contact-email-hint" class="hint">Used only for order updates.</p>
    <p id="contact-email-error" class="field-error"><span class="visually-hidden">Error: </span>Enter an email address like name@example.com.</p>
    <input id="contact-email" name="email" type="email" autocomplete="email" value="ada@"
           aria-invalid="true" aria-describedby="contact-email-hint contact-email-error">
  </div>

  <button id="contact-submit" type="submit">Add contact</button>
</form>
```

Checklist:

- **`aria-invalid="true"`** only on fields that currently fail. Remove it (do not set `"false"`
  by habit) when valid.
- **`aria-describedby`** lists the hint **and** the error id. Keep both; order hint then error.
- **The message says how to fix it** (3.3.3): "Enter an email address like name@example.com",
  not "Invalid".
- **Not by color alone** (1.4.1): visible icon or "Error:" prefix, thicker border, text.
- **Keep the user's values.** Escape them when rendering.
- **Stable `id`s** on the fields and the submit button, so htmx's focus restore and the summary
  links keep working across swaps.
- `hx-target="this"` + `hx-swap="outerHTML"` on the form itself: valid in both 2.x and 4.x
  without relying on inheritance.

## 3. Move focus to the errors

After a failed submit the focused submit button is replaced. Decide where focus goes:

- **Several fields / long form**: focus the **error summary** (`tabindex="-1"` + `autofocus` in the
  fragment). Its heading tells how many problems; each link jumps to its field.
- **One field / short form, no summary**: put `autofocus` on the **first invalid field**. The
  screen reader reads label, invalid state and the described-by error.

htmx focuses the first `[autofocus]` in swapped content (2.x and 4.x). On the no-JS path the
browser does the same on page load, so the same markup serves both.

Do not also put `role="alert"` on a summary that receives focus: it gets read twice.

For a full page response (no JS), prefix the document title with "Error: " so the failure is
announced on page load (2.4.2).

## 4. Success

Return 200 with the fresh form (and OOB updates for lists and toasts). If the submit button keeps
its `id`, htmx restores focus to it. If "add another" is the next step, `autofocus` the first
field instead. Confirm with a status message (`toasts.md`), not by moving focus to it.

## 5. Native validation first

Keep `required`, `type="email"`, `minlength` etc. They give instant, localized messages, and
htmx respects them:

- htmx 2.x does not report native validation errors to the user by default. Enable
  `htmx.config.reportValidityOfForms = true` (shows the browser bubbles and focuses the first
  invalid field, like a normal submit).
- htmx 4.x validates forms by default (`hx-validate` defaults to true for forms without
  `novalidate`).

The server still validates everything; native checks are a convenience.

## 6. Inline (per field) validation

`hx-post="/contacts/validate-email" hx-trigger="change" hx-target="#contact-email-error"` can
check one field on blur. Rules:

- Validate on `change`/blur, not on every keystroke; errors appearing while the user is still
  typing are noise.
- Swap only the message element (`innerHTML` into an existing `#...-error` element that is
  already referenced by `aria-describedby`) and toggle `aria-invalid` on the input, or swap the
  whole field wrapper keeping the input `id` so htmx restores focus and selection.
- Synchronize with the form submit: `hx-sync="closest form:abort"` on the field.

## Sources

- htmx 2 docs, "Configuring Response Handling" (422 example): https://htmx.org/docs/
- htmx 2 config (`reportValidityOfForms`, `historyRestoreAsHxRequest`): https://htmx.org/reference/
- htmx 4 docs, "Form Validation", "HTTP Response Code Handling": https://four.htmx.org/docs.md
- htmx 4 hx-status: https://four.htmx.org/reference/attributes/hx-status
- WCAG 2.2 Understanding 3.3.1 Error Identification: https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html
- WCAG 2.2 Understanding 3.3.3 Error Suggestion: https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html
- WCAG 2.2 Understanding 3.3.2 Labels or Instructions: https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html
- WCAG 2.2 Understanding 4.1.2 Name, Role, Value: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
