'use strict';

// Keyboard smoke test for the demo (Chromium via Playwright).
// Playwright is NOT a dependency of this repo. Point NODE_PATH at an existing install:
//   NODE_PATH=/path/to/node_modules node examples/keyboard-test.js
// Runs the same checks on htmx 2.x and 4.x. One version only: HTMX=4 node examples/keyboard-test.js
// Exits non-zero on the first failed check.

const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (err) {
  process.stderr.write('Playwright not found. Run with NODE_PATH=/path/to/node_modules (see the header of this file).\n');
  process.exit(2);
}

function startServer(htmx) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '0', HTMX: htmx }) });
    child.stdout.on('data', (chunk) => {
      const m = String(chunk).match(/http:\/\/[\d.]+:(\d+)/);
      if (m) resolve({ child, base: `http://127.0.0.1:${m[1]}` });
    });
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    child.on('error', reject);
    child.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
}

const active = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el && el !== document.body ? (el.id || el.textContent.trim()) : 'BODY';
});

// Focus moves can be deferred (Alpine ticks, htmx settle), so poll instead of sampling once.
async function expectFocus(page, expected, message) {
  try {
    await page.waitForFunction((want) => {
      const el = document.activeElement;
      const got = el && el !== document.body ? (el.id || el.textContent.trim()) : 'BODY';
      return got === want;
    }, expected, { timeout: 2000 });
  } catch (err) {
    assert.equal(await active(page), expected, message);
  }
}

// htmx 4.x sets document.title after the swap (and its view transition) finishes, which is later
// than the focus move, so poll here too.
async function expectTitle(page, pattern) {
  try {
    await page.waitForFunction((source) => new RegExp(source).test(document.title), pattern.source, { timeout: 2000 });
  } catch (err) {
    assert.match(await page.title(), pattern);
  }
}

function ok(name) {
  process.stdout.write(`ok - ${name}\n`);
}

async function testDialog(page) {
  const trigger = page.getByRole('button', { name: 'Details for Ada Example' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('contact-dialog').open);
  await expectFocus(page, 'dialog-title', 'initial focus on the dialog title');
  ok('dialog opens on Enter, content loaded by hx-get, focus on its title');

  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const el = document.activeElement;
      return { inDialog: document.getElementById('contact-dialog').contains(el), tag: el ? el.tagName : null };
    });
    // A native modal <dialog> makes the page inert; Tab may cycle through browser UI, never the page.
    assert.ok(inside.inDialog || inside.tag === 'BODY', `Tab ${i + 1} stayed out of the inert page (got ${inside.tag})`);
  }
  ok('Tab never reaches page content behind the modal');

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('contact-dialog').open);
  assert.equal(await trigger.evaluate((el) => el === document.activeElement), true, 'focus returned to the trigger');
  ok('Escape closes the dialog and focus returns to the trigger');
}

async function testTabs(page) {
  await page.locator('#tab-summary').focus();
  const expectTab = async (id, label) => {
    await expectFocus(page, id, `${label}: focus`);
    assert.equal(await page.getAttribute(`#${id}`, 'aria-selected'), 'true', `${label}: aria-selected`);
    assert.equal(await page.getAttribute(`#${id}`, 'tabindex'), '0', `${label}: roving tabindex`);
    // x-show reveals on Alpine's next tick, so wait instead of sampling once.
    await page.locator(`#${id.replace('tab-', 'panel-')}`).waitFor({ state: 'visible', timeout: 2000 });
  };
  await page.keyboard.press('ArrowRight');
  await expectTab('tab-shipping', 'ArrowRight');
  await page.keyboard.press('End');
  await expectTab('tab-history', 'End');
  await page.keyboard.press('ArrowRight');
  await expectTab('tab-summary', 'ArrowRight wraps');
  await page.keyboard.press('ArrowLeft');
  await expectTab('tab-history', 'ArrowLeft wraps');
  await page.keyboard.press('Home');
  await expectTab('tab-summary', 'Home');
  assert.equal(await page.isVisible('#panel-shipping'), false, 'inactive panel hidden');
  await page.keyboard.press('Tab');
  await expectFocus(page, 'panel-summary', 'Tab leaves the tablist to the active panel');
  ok('tabs: arrows, Home/End, wrap, roving tabindex, Tab to panel');
}

async function testMenu(page) {
  const button = page.locator('#actions-button');
  await button.focus();
  await page.keyboard.press('Enter');
  await expectFocus(page, 'Duplicate', 'Enter focuses the first item');
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('ArrowUp');
  await expectFocus(page, 'Export as CSV', 'ArrowUp wraps to the last item');
  await page.keyboard.press('Escape');
  await expectFocus(page, 'actions-button', 'Escape returns focus to the button');
  assert.equal(await button.getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('ArrowDown');
  await expectFocus(page, 'Duplicate', 'ArrowDown on the button opens the menu on the first item');
  await page.keyboard.press('ArrowDown');
  await expectFocus(page, 'Archive', 'ArrowDown moves to the next item');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#toasts .toast >> text=archived');
  await expectFocus(page, 'actions-button', 'activating an item closes the menu, focus back on the button');
  ok('menu button: Enter/arrows/Escape, item activation posts via htmx and shows a toast');
}

async function testValidation(page) {
  await page.locator('#contact-submit').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#contact-error-summary');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'contact-error-summary');
  assert.equal(await page.locator('#contact-form [aria-invalid="true"]').count(), 2);
  assert.equal(await page.getAttribute('#contact-name', 'aria-describedby'), 'contact-name-error');
  ok('422 is swapped, error summary gets focus, fields have aria-invalid + aria-describedby');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // first link in the summary
  await expectFocus(page, 'contact-name', 'summary link moves focus to the field');
  await page.keyboard.type('Zoe Test');
  await page.locator('#contact-email').fill('zoe@example.net');
  await page.locator('#contact-submit').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#contact-list >> text=Zoe Test');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'contact-submit');
  assert.equal(await page.locator('#contact-form [aria-invalid]').count(), 0);
  ok('success: form reset, list updated out of band, focus kept on the submit button (stable id)');
}

async function testDeleteFocus(page) {
  await page.locator('#task-1-delete').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.getElementById('task-1'));
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'task-2-delete');
  ok('deleting the focused row moves focus to the next row (autofocus in the response)');

  const toast = page.locator('#toasts .toast', { hasText: 'Write release notes' });
  await toast.waitFor();
  await toast.getByRole('button', { name: 'Dismiss' }).click();
  await toast.waitFor({ state: 'detached' });
  ok('toast from the response is an Alpine component without Alpine.initTree()');
}

async function testSearch(page) {
  await page.locator('#order-q').fill('ada');
  await page.waitForFunction(() => document.getElementById('search-status').textContent.includes('found for'));
  assert.match(await page.textContent('#search-status'), /^2 orders found/);
  assert.equal(await page.getAttribute('#order-results', 'aria-busy'), null, 'aria-busy cleared');
  await expectFocus(page, 'order-q', 'typing focus untouched by the swap');
  ok('active search updates the existing role=status region, aria-busy cleared, focus stays in the input');
}

async function testNavigation(page) {
  await page.getByRole('link', { name: 'Reports' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/pages/reports');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'page-heading');
  await expectTitle(page, /^Reports/);
  assert.equal(await page.getAttribute('a[aria-current="page"]', 'href'), '/pages/reports');
  ok('hx-push-url navigation: URL, <title>, aria-current and focus on the new heading');
}

async function testSearchFailure(page) {
  const before = await page.textContent('#order-results');
  await page.locator('#order-q').fill('fail');
  await page.waitForFunction(() => document.getElementById('search-status').textContent.startsWith('Search failed'));
  assert.equal(await page.textContent('#order-results'), before, 'previous results kept');
  assert.equal(await page.getAttribute('#order-results', 'aria-busy'), null, 'aria-busy cleared after a failure');
  await expectFocus(page, 'order-q', 'focus stays in the input after a failure');
  ok('500: previous results stay, the failure is announced, focus stays in the input');
}

async function testBack(page) {
  // Full page load on Overview first, so Back returns to a URL htmx pushed or replaced itself.
  await page.getByRole('link', { name: 'Overview' }).click();
  await page.waitForURL('**/pages/overview');
  await expectFocus(page, 'page-heading', 'focus on the heading after the forward navigation');
  await page.goBack();
  await page.waitForURL('**/pages/reports');
  await page.waitForFunction(() => document.getElementById('page-heading').textContent === 'Reports');
  await expectFocus(page, 'page-heading', 'focus on the heading after Back');
  assert.equal(await page.locator('h1').count(), 1, 'the whole page is there after Back, not only the fragment');
  assert.equal(await page.locator('#order-search').count(), 1, 'the rest of the page survived Back');
  await expectTitle(page, /^Reports/);
  ok('Back: full page restored, <title> and focus on the region heading');
}

async function run(htmx) {
  const { child, base } = await startServer(htmx);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(base);
    await page.waitForFunction(() => window.Alpine && window.htmx);
    const version = await page.evaluate(() => window.htmx.version);
    assert.ok(version.startsWith(`${htmx}.`), `expected htmx ${htmx}.x, got ${version}`);
    process.stdout.write(`# htmx ${version}\n`);
    await testDialog(page);
    await testTabs(page);
    await testMenu(page);
    await testValidation(page);
    await testDeleteFocus(page);
    await testSearch(page);
    await testSearchFailure(page);
    await testNavigation(page);
    await testBack(page);
    assert.deepEqual(errors, [], 'no page errors');
    ok('no JavaScript errors');
  } finally {
    await browser.close();
    child.kill();
  }
}

(async () => {
  for (const htmx of process.env.HTMX ? [process.env.HTMX] : ['2', '4']) await run(htmx);
})().catch((err) => {
  process.stderr.write(`not ok - ${err.message}\n`);
  process.exitCode = 1;
});
