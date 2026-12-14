# Combobox / autocomplete with `hx-get`

A correct ARIA combobox is one of the hardest widgets to get right: `aria-activedescendant`
management, `aria-expanded`, selection that follows focus, Escape semantics, screen reader
differences, mobile behavior. **Do not improvise one.** Pick the simplest pattern that meets the
need, in this order:

1. **Native `<select>`** when the options are known and fewer than a few hundred.
2. **Search form + results list** ("active search"): an input, a status line with the count, and
   a list of ordinary links or buttons below. No `role="combobox"`, nothing to manage. This
   covers most "find a contact/order" needs and is what the demo uses.
3. **`<input list>` + `<datalist>`** for free-text suggestions where a wrong suggestion is
   harmless. Browser and screen reader support is uneven (styling, zoom, announcement), so test it.
4. **A real combobox** only when the value must be picked from a large remote set inside a form
   field. Then follow the APG pattern and its "Editable Combobox With List Autocomplete" example
   exactly, and test with at least two screen readers.

## Pattern 2: active search (recommended)

```html
<form role="search" action="/contacts" method="get"
      hx-get="/contacts" hx-target="#contact-results" hx-swap="innerHTML"
      hx-trigger="submit, input delay:400ms" hx-sync="this:replace">
  <label for="contact-q">Search contacts</label>
  <input id="contact-q" name="q" type="search" autocomplete="off">
  <button type="submit">Search</button>
</form>
<p id="contact-search-status" role="status"></p>
<div id="contact-results"></div>
```

Response: the list plus `<p id="contact-search-status" hx-swap-oob="innerHTML">3 contacts found.</p>`.
Focus stays in the input; the count is announced; results are reached with Tab. Works without
JavaScript through the form's `action`.

## Pattern 4: skeleton of a real combobox

This is the **structure** only. The keyboard logic (Down/Up move `aria-activedescendant`, Enter
accepts, Escape closes then clears, Alt+Down opens, typing filters, pointer selection, blur
handling) must follow the APG page; copy the behavior from its example rather than from this file.

```html
<label for="customer-input" id="customer-label">Customer</label>
<div class="combobox">
  <input id="customer-input" name="customer" type="text"
         role="combobox"
         aria-autocomplete="list"
         aria-expanded="false"
         aria-controls="customer-listbox"
         autocomplete="off"
         hx-get="/customers/options" hx-trigger="input changed delay:300ms"
         hx-target="#customer-listbox" hx-swap="innerHTML" hx-sync="this:replace">
  <!-- The listbox element is always in the DOM; responses only replace its options. -->
  <ul id="customer-listbox" role="listbox" aria-labelledby="customer-label" hidden></ul>
</div>
<p id="customer-status" role="status" class="visually-hidden"></p>
<input type="hidden" name="customer_id" id="customer-id">
```

```html
<!-- Response of GET /customers/options?customer=ad -->
<li role="option" id="customer-opt-17" data-value="17">Ada Example</li>
<li role="option" id="customer-opt-42" data-value="42">Adam Placeholder</li>
<p id="customer-status" hx-swap-oob="innerHTML">2 suggestions.</p>
```

Contract the script must keep (APG):

- DOM focus **stays on the input**; the "current" option is referenced by
  `aria-activedescendant` on the input and marked `aria-selected="true"`.
- `aria-expanded="true"` exactly while the listbox is shown; `hidden` removed at the same time.
- After a swap, clear `aria-activedescendant` if it points to an option that no longer exists.
- Escape closes the listbox (and, if already closed, may clear the input).
- Choosing an option writes its label into the input and its value into the hidden field.
- The number of results is announced through the existing status element, not by re-reading
  the list.
- Each option is at least 24x24 CSS px (2.5.8) and the visual highlight matches
  `aria-activedescendant`.

If the team cannot commit to that contract and the screen reader testing, use pattern 2.

## Sources

- APG Combobox pattern: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
- APG Editable Combobox With List Autocomplete example: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/
- htmx 2 `hx-trigger`, `hx-sync`: https://htmx.org/attributes/hx-trigger/ , https://htmx.org/attributes/hx-sync/
- htmx 4 docs, "Boosting & Progressive Enhancement" (active search wrapped in a form): https://four.htmx.org/docs.md
- WCAG 2.2 Understanding 4.1.3 Status Messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
