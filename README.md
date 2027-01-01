# A11yKit

[![npm version](https://img.shields.io/npm/v/@a11yfox/a11ykit.svg)](https://www.npmjs.com/package/@a11yfox/a11ykit)
[![Bundle Size](https://deno.bundlejs.com/?q=@a11yfox/a11ykit&badge)](https://bundlejs.com/?q=@a11yfox/a11ykit)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/patrickfox/a11ykit/blob/master/LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/@a11yfox/a11ykit.svg)](https://www.npmjs.com/package/@a11yfox/a11ykit)

## Essential JavaScript utilities that empower modern accessibility

A11yKit is a lightweight, JS accessibility (a11y) library that provides essential UI utilities for managing focus, announcing screen reader (SR) messages, hiding content from SR's, and managing motion/animation preferences. Built with modern web development in mind, it offers a clean API with full type safety and comprehensive browser support.

**[Visit the A11yKit website](https://a11ykit.a11yfox.com)**

**Something not working as expected?** [Try the screen reader test harness](https://a11ykit.a11yfox.com/test-manual/). It can open a GitHub issue with your results filled in.

## Features

- 🎯 **Focus Management** - Dynamically place focus on any element without hardcoded tabindex
- 📢 **Screen Reader Announcements** - Announce messages to improve understanding for SR users
- 🔒 **ARIA State Management** - Hide/show content from screen readers
- 🎨 **Motion Preferences** - Detect and respond to `prefers-reduced-motion`
- ⚡ **Lightweight** - Minimal footprint, no dependencies
- ✅ **Well Tested** - Comprehensive Jest test suite, plus a manual screen reader harness

## Why use A11yKit?

Accessibility fixes tend to pile up. One developer adds a live region, another
adds a `tabindex`, and before long the code is hard to maintain and the fixes get
in each other's way. A11yKit gives your whole team one way to do each job.

**One place for announcements.** When every component has its own live region,
messages can cut each other off or go missing, and it's hard to tell which region
is at fault. With `announce()`, every message goes through one function. It
manages the live region for you, and switches to ARIA Notify when a modal blocks
it. It can also [combine messages](#joining) that arrive close together, so that
none cuts another off. It does this during a modal by default, or everywhere with
[one setting](#configureannounceconfig).

**Focus without hardcoded `tabindex`.** Sometimes focus needs to move to something
that can't normally receive it, such as a heading after an item is deleted.
`access()` makes the element focusable, moves focus there, and cleans up when
focus leaves. Nothing extra stays in your HTML.

**A habit your team can share.** Two functions are easier to learn, review and
search for than a different fix in every component. When browsers or screen
readers change, you can update one library instead of hunting through your code.

There are also helpers for hiding content from screen readers and respecting
motion preferences.

## What's new in 2.1

**Announcements are now heard while a native modal is open.** In 2.0, if you
called `announce()` while a `<dialog>` opened with `showModal()` was on screen,
screen reader users heard nothing. A11yKit speaks through a hidden live region in
the page, and an open modal blocks everything behind it, including that region.

To fix this, 2.1 adds support for ARIA Notify (`document.ariaNotify()`), a newer
browser feature that sends a message to the screen reader without a live region.
A11yKit switches to it only when the live region is blocked. The rest of the time,
announcements work as they did in 2.0. You don't need to change any code.

- **Browser support:** ARIA Notify needs Chrome or Edge 141, Firefox 150, or
  Safari 27 on macOS 27 or iOS 27. In older browsers, A11yKit automatically falls back to
  the live region, so announcements work as they did in 2.0. For them to be heard
  while a native modal is open, you need to
  [put the live region inside the dialog](#support-for-announcements-during-a-modal).
- **Custom modals:** if you build modals with `aria-modal="true"` instead of a
  native `<dialog>`, turn on ARIA Notify with
  [one setting](#configureannounceconfig).

See the [changelog](CHANGELOG.md) for everything in this release.

## Tested with real screen readers

Automated tests verify DOM state. They cannot tell you whether anything was
actually *spoken* — which is where the interesting failures live. Every release
is checked by hand against real assistive technology.

**[Try the test harness](https://a11ykit.a11yfox.com/test-manual/)** with your own
screen reader. There's nothing to install, and when you're done it can open a
GitHub issue with your results filled in.

| Screen reader | Browsers |
|---|---|
| VoiceOver (macOS 27) | Safari 27 |
| VoiceOver (macOS 26) | Safari 26, Chrome, Brave |
| NVDA 2026 (Windows 11) | Chrome |
| JAWS 2026 (Windows 11) | Chrome |

For 2.1, the runs covered what changed: announcements during modals, joining,
keys and `configureAnnounce()`. VoiceOver with Safari 27, NVDA and JAWS were each
run again for it. Ordinary announcements were also run on Safari 27.

Each case states what to do, what you should hear, and the specific symptom that
counts as a failure — so a result is a judgement about speech, not about markup.

This matters because live region behaviour genuinely varies between screen
readers and browser engines, in ways the DOM does not reveal. Testing one
pairing is not enough to know a fix works, which is why the harness exists and
why the timing values in the source were measured rather than chosen.

## Why I made A11yKit

When auditing web sites for accessibility compliance, I often find well-meaning attempts to make the experience more accessible, but they are often ad-hoc, one-off fixes that clutter the HTML with unnecessary, redundant, and even detrimental code. Examples:
- Hardcoded `tabindex` attributes on elements that should not be focusable
- Overzealous and unmanageable use of `aria-live` that creates a broken experience

I firmly believe that accessibility solutions should be simple and elegant, minimize code clutter (and potential for future issues), and rely on a foundation of semantic HTML and minimal `aria-*` and `role` attributes to improve the accessible experience. A11yKit provides a set of tools that makes announcing important messages to screen reader users, and managing focus, easy and manageable.

With that said - A11yKit is not a cure-all for your accessibility challenges.  While the goal of A11yKit is to make these techniques easier to manage, misuse can lead to an inaccessible experience. Use these functions minimally and with great care - and **always test your experiences using screen readers**.

Questions? Thoughts? Submit an issue/question on the [A11yKit GitHub page](https://github.com/patrickfox/a11ykit/issues).

## Getting Started

```bash
npm install @a11yfox/a11ykit
```

```js
import {
  access,
  announce,
  configureAnnounce,
  ariaHide,
  ariaUnhide,
  prefersReducedMotion,
  watchReducedMotion
} from '@a11yfox/a11ykit';
```

### No build step

A11yKit has no dependencies, so both builds run directly from a CDN in a plain
HTML page with no tooling at all.

#### ES module

```html
<script type="module">
  import { access, announce, ariaHide, ariaUnhide, prefersReducedMotion }
    from 'https://cdn.jsdelivr.net/npm/@a11yfox/a11ykit@2.1.0/dist/a11ykit.esm.js';

  announce('Settings saved');
</script>
```

Repeating that URL in every module gets unwieldy, and changing the pinned
version means editing each one. An import map lets you declare it once:

```html
<script type="importmap">
{
  "imports": {
    "@a11yfox/a11ykit": "https://cdn.jsdelivr.net/npm/@a11yfox/a11ykit@2.1.0/dist/a11ykit.esm.js"
  }
}
</script>

<script type="module">
  import { announce } from '@a11yfox/a11ykit';
</script>
```

Import maps apply to ES modules only — they resolve bare specifiers for
`import` statements, so they have no effect on the UMD build below, which
loads as a classic script. The import map must also appear before the first
module that relies on it.

#### UMD global

For classic scripts, inline handlers, or anywhere `type="module"` is not an
option:

```html
<script src="https://cdn.jsdelivr.net/npm/@a11yfox/a11ykit@2.1.0/dist/a11ykit.umd.min.js"></script>
<script>
  A11yKit.announce('Settings saved');
</script>
```

The UMD build exposes everything on a global named `A11yKit`.

## API Reference

### `access(element, placeFocusBefore?, options?)`

Dynamically place focus on any element without hardcoded tabindex attributes.

**Parameters:**
- `element: HTMLElement` - The element to receive focus
- `placeFocusBefore?: string` - Optional. When provided, creates a visually hidden span before the element, uses the string as its text content, and places focus there instead of on the element itself.

  The parameter is currently typed `string | boolean`. Passing `true` inserts an *empty* hidden span, which announces nothing — pass the message you want read instead. The `boolean` half of the type is deprecated and will be removed in a future release.

  The message is inserted as text, not markup.
- `options?: { preventScroll?: boolean }` - Optional. `preventScroll: true` focuses without scrolling the element into view, for when you have already positioned the viewport yourself.

**Returns:** `HTMLElement` - The element that actually received focus: the target, or the temporary span when `placeFocusBefore` was used.

**Behavior:**
- Places focus on the target element
  - If a string message is provided as a second parameter, the script will create a temporary, non-visible element that contains the message.
- Screen readers will read the contents of the target element
- Automatically cleans up on blur, and restores any original tabindex state
- Elements the browser already focuses — links, buttons, form controls, `summary`, `iframe`, media with controls, `contenteditable` — are focused directly, with no `tabindex` or `data-ogti` written at all. Only elements that are not natively focusable take the tabindex path.

**Example:**
```typescript
const heading = document.querySelector('h2')!;

// Place focus on the heading directly
access(heading);

// Place focus on a hidden, temporary element with a screen reader announcement
access(heading, 'File deleted');
```

**Why use `access()`?**
The unchecked use of `tabindex` by development teams can lead to:
- Inefficient and cluttered code
- Unintended consequences, including accessibility issues

As a best practice, teams should avoid hardcoding tabindex attributes, and instead use `access()` for focus management.

#### What is focus management?

Focus management is act of placing keyboard focus on a DOM element for the purpose of improving the accessible experience. Generally, focus should be left alone for the user to manage via their own actions. In some cases though, typically due to dynamic UI updates, focus can be lost and must be placed on another element in order to avoid the loss of focus. Placing focus on a non-focusable element (e.g. a heading) is not possible - unless it has a `tabindex`. A more efficient and flexible solution is to dynamically place focus using `access()`. `access()` works by dynamically adding a `tabindex="-1"` to the traget element, then calling `focus()` on that element. Once the user moves focus away, the `tabindex` attribute is removed (or restored to it's original state).

#### Use Cases

Certain scenarios merit focus management:
- Deletion: If an item is deleted via a delete button, and the delete button is removed from the UI, focus can be placed on a nearby heading.

---

### `announce(message, manners?, options?)`

Announce a message to screen reader users without moving focus.

**Parameters:**
- `message: string` - The message to announce. Markup is read literally, not rendered, so it is safe to pass user- or server-supplied content.
- `manners?: 'polite' | 'assertive'` - Announcement priority (default: `'polite'`)
- `options?: { key?: string }` - Optional. When announcements are being joined, a later one replaces an earlier one with the same `key`. See [Keys](#keys).

**Returns:** `HTMLElement` - The live region. **Deprecated:** the return value will be removed in a future release, so don't rely on it. The region stays empty when `ariaNotify()` is used.

**Example:**
```typescript
// Polite: for most messages
announce('Form saved successfully');

// Assertive: for urgent messages only
announce('Error: Please correct the highlighted fields', 'assertive');
```

Write each message so it makes sense by itself. Users may hear it right after
another one, or without the one before it. "3 results loaded" works in either
case. "3" or "Done" doesn't.

#### How announcements are delivered

By default, `announce()` uses a live region. A native modal
(`<dialog>` opened with `showModal()`) makes the rest of the page inert, and a
live region in the page behind it is silent. So when a native modal or `inert`
blocks the live region, `announce()` uses
[`document.ariaNotify()`](https://developer.mozilla.org/en-US/docs/Web/API/Document/ariaNotify)
instead. You don't need to change any code.

| `transport` setting | Live region reachable | Live region blocked |
|---|---|---|
| Not set | Live region | `ariaNotify()`, with joining |
| `'ariaNotify'` | `ariaNotify()`, with joining | `ariaNotify()`, with joining |
| `'live-region'` | Live region | Live region, which is silent |

Where the browser doesn't support `ariaNotify()`, every announcement goes
through the live region, and `'ariaNotify'` still joins them. To change the
setting, see [`configureAnnounce()`](#configureannounceconfig).

**With the live region:**
- Creates or reuses a single `#announce-this` element.
- Each announcement replaces the text of the one before. If several are made in
  the same task, only the last is heard. If they are further apart, whether the
  earlier one finishes depends on the screen reader.
- Waits 100ms before the **first** announcement, so that screen readers know
  about the region before its text changes. Without the wait, the first
  announcement is silent. If several are made during it, the latest is spoken.
- Empties the region after 500ms.
- Adds a non-breaking space to every other repeat of the same message, because
  screen readers can skip text they have just spoken. The space isn't spoken,
  but use `.trim()` if your tests check the region's text.

#### Joining

Announcements made close together can cut each other off. When `announce()` uses
`ariaNotify()`, it waits 150ms after the first announcement, then sends
everything made in that time as one message:

- Assertive announcements come first, then polite ones, each in the order made.
  If any is assertive, the whole message is.
- A period is added between announcements that don't already end a sentence, so
  there is a pause between them.

```typescript
// With a native modal open
announce('Address saved');
announce('Shipping updated');
// Sent as "Address saved. Shipping updated"
```

An announcement made after the 150ms can still interrupt the one being spoken.

#### Keys

Some announcements are only worth hearing in their latest form, such as a
changing result count. Give them the same `key`, and only the latest is kept:

```typescript
// With a native modal open
announce('Loading results', 'polite', { key: 'results' });
announce('3 results loaded', 'polite', { key: 'results' });
// Sent as "3 results loaded"
```

Keys only matter while announcements are being joined. They have no effect on
announcements more than 150ms apart, or on those sent through the live region
without joining.

#### Support for announcements during a modal

`ariaNotify()` is available in Chrome and Edge 141, Firefox 150, and Safari 27 on
macOS 27 and iOS 27. Safari 27 on macOS 26 doesn't have it.

With a native modal open, the live region was silent and `document.ariaNotify()`
was heard on each of these:

| Screen reader | Browser | System |
|---|---|---|
| VoiceOver | Safari 27.3.1 | macOS 27.3.1 |
| VoiceOver | Brave | macOS 26.7.3 |
| NVDA 2026.3.3 | Chrome 159 | Windows 11 |
| JAWS 2026 | Chrome 159 | Windows 11 |
| VoiceOver | Chrome | iOS 27.2.1 |

Firefox, Edge, and Android screen readers haven't been tested.

**In browsers without `ariaNotify()`**, announcements made while a native modal is
open are still silent by default. To fix that, put the live region inside the
dialog while it is open. `announce()` uses an existing `#announce-this` element
if there is one:

```typescript
const dialog = document.querySelector('dialog')!;

function openDialog() {
  // Only one element can have this id
  document.getElementById('announce-this')?.remove();

  const region = document.createElement('div');
  region.id = 'announce-this';
  // Set this before adding the region, or Safari won't announce it
  region.setAttribute('aria-live', 'polite');
  region.style.cssText =
    'position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;';
  dialog.append(region);
  dialog.showModal();
}

// A closed dialog is hidden, and so is a region inside it.
// announce() creates a new one in the page when it next needs it.
dialog.addEventListener('close', () => {
  document.getElementById('announce-this')?.remove();
});
```

**Why use `announce()`?**
Multiple live regions create debugging complexity and conflicts. Sending every message through `announce()` gives you one place to manage them.

---

### `configureAnnounce(config)`

Choose how `announce()` delivers messages across your app. This is optional. Call
it once, at startup.

**Parameters:**
- `config.transport: 'ariaNotify' | 'live-region'` - How to deliver announcements. Other values are ignored.

**Example:**
```typescript
import { configureAnnounce } from '@a11yfox/a11ykit';

configureAnnounce({ transport: 'ariaNotify' });
```

**Use `'ariaNotify'` if your app has custom modals**, meaning
`role="dialog"` with `aria-modal="true"` in place of a native `<dialog>`. They can
silence the live region too, but `announce()` can't detect them reliably, so it
doesn't try. In Safari with VoiceOver, for example, an announcement was silent
when a button in the dialog was pressed from the keyboard, but heard when it was
clicked with a mouse. Test these dialogs with the keyboard.

This setting affects every announcement, not only those made during a modal:
- Each one waits 150ms, so that others can be joined to it.
- On VoiceOver, a new `ariaNotify()` message interrupts the one being spoken,
  even if both are polite. In Safari, polite live region messages wait their
  turn instead. Announcements more than 150ms apart can therefore be cut off in
  Safari when they wouldn't be by default. NVDA and JAWS finished the first
  message either way.

**Use `'live-region'` to turn `ariaNotify()` off**, if it is accepted but not
spoken where your users are. One cause is an `aria-notify` permissions policy
that blocks it. Announcements are then silent while a native modal or `inert`
blocks the live region, unless you put the region inside the dialog as shown above.

---

### `ariaHide(parent?)` and `ariaUnhide(parent?)`

Manage ARIA visibility to hide/show content from assistive technology.

**Parameters:**
- `parent?: HTMLElement` - Element to hide/unhide (default: `document.body`)

**`ariaHide()` Behavior:**
- Sets the `inert` attribute on the parent element, which removes the subtree
  from the accessibility tree *and* the tab order in one step, enforced
  continuously by the browser
- Writes no `tabindex` and no `data-ogti` — there is nothing to bookkeep
- Leaves an element that is already `inert` untouched
- **Requires `inert`** (Chrome 102, Firefox 112, Safari 15.5 and later). On an
  older browser it warns once and does nothing — `1.1.x` still ships the
  `aria-hidden` plus `tabindex` implementation if you need to support them

**`ariaUnhide()` Behavior:**
- Removes `inert`, but only if `ariaHide()` set it

> **Changed in 2.0:** `ariaHide()` no longer sets `aria-hidden="true"` in
> browsers that support `inert`. If you assert on `aria-hidden` in tests, see
> [Upgrading from 1.x](#upgrading-from-1x).

**Example:**
```typescript
const modal = document.querySelector('#modal')!;
const sidebar = document.querySelector('#sidebar')!;

// Hide sidebar when modal opens
ariaHide(sidebar);

// Show sidebar when modal closes  
ariaUnhide(sidebar);

```

**Hiding the page behind a modal**

Hide the content *beside* the dialog, not a common ancestor of both. Calling
`ariaHide(document.body)` hides the dialog along with everything else, which is
the opposite of the intent. Current versions of Chrome also refuse to apply
`aria-hidden` to an element containing the focused element, and log a console
warning, so the pattern misbehaves as soon as focus moves into the dialog.

```html
<body>
  <div id="app"><!-- page content --></div>
  <div id="modal-root"><!-- dialog renders here --></div>
</body>
```

```typescript
// Open
ariaHide(document.querySelector('#app')!);

// Close
ariaUnhide(document.querySelector('#app')!);
```

**When not to reach for `ariaHide()`**

For most modal dialogs in 2026, `<dialog>.showModal()` is the better answer: the
browser makes the rest of the page inert for you, with no bookkeeping and no
attribute to remember to remove. Reach for `ariaHide()` when you need to hide a
region that isn't a modal, or when you can't use a native dialog.

Since 2.0 this is enforced by the browser rather than snapshotted, so content
rendered into the subtree after hiding is covered automatically, and shadow
roots are included. Both were real gaps in the previous implementation.

**Why use `ariaHide()`/`ariaUnhide()`?**
Properly managing ARIA states and focus trapping requires careful coordination of multiple attributes. These functions handle the complexity automatically and reversibly.

---

### `prefersReducedMotion()`

A utility function that 1) toggles a CSS class (`prm`) on the body tag based on the system's reduced motion setting, and 2) returns the current reduced motion setting's value. The function also creates a change event listener that updates the `prm` class dynamically.

**Type:** `() => boolean`

**Behavior:**
- SSR-safe with lazy initialization (only accesses `window` when first called)
- Returns current value based on `(prefers-reduced-motion: reduce)` media query
- Adds/removes `prm` class on `document.body`
- Automatically updates when user changes system preferences

**Example:**
```typescript
// Check preference
if (prefersReducedMotion()) {
  // Skip or reduce animations
  element.style.transition = 'none';
} else {
  // Use full animations
  element.style.transition = 'transform 0.3s ease';
}

// Or use CSS with the body class
// NOTE: the .prm class won't be added until prefersReducedMotion() is called, preferably on DOMContentLoaded

// Initialize when DOM is ready to enable the CSS approach
document.addEventListener('DOMContentLoaded', () => {
  prefersReducedMotion();
});

/* In CSS, create your animations: */
.animated {
  transition: transform 0.3s ease;
}

/* ...and reset/disable them when the .prm class is present: */
body.prm .animated {
  transition: none;
}

```

**Why use `prefersReducedMotion()`?**
Respecting user motion preferences is crucial for accessibility, particularly for users with vestibular disorders. This provides an easy, SSR-safe way to conditionally disable animations.

---

### `watchReducedMotion(options?)`

The side effect half of `prefersReducedMotion()`, separated so it can be opted
into, configured, and torn down.

**Parameters:**
- `options?.className?: string` - Class to toggle. Defaults to `prm`.
- `options?.target?: HTMLElement` - Element to toggle it on. Defaults to `document.body`.

**Returns:** `() => void` - Stops watching and removes the class.

**Example:**
```typescript
const stop = watchReducedMotion();

// In a single-page app or a test, release it when you are done:
stop();
```

```typescript
// Avoid a collision, or mark something other than the body
const stop = watchReducedMotion({
  className: 'reduce-motion',
  target: document.querySelector('#app')!
});
```

**Why this exists alongside `prefersReducedMotion()`:**
`prefersReducedMotion()` reads like a getter but also mutates the DOM and
registers a listener that can never be removed — awkward in single-page apps,
tests, and hot reload. `watchReducedMotion()` makes the side effects explicit
and reversible. Calling it before `document.body` exists is safe: the class is
applied once the document is ready rather than being silently skipped.

`prefersReducedMotion()` itself hasn't changed, so existing code keeps working. New code should prefer the pair: `prefersReducedMotion()` when you just
need the value, `watchReducedMotion()` when you want the class.

**When you need neither:** CSS `@media (prefers-reduced-motion: reduce)` handles
the majority of cases with no JavaScript at all. The class is for when you need
to branch in JS, or want to avoid repeating the media query across many rules.

## Changes

See [CHANGELOG.md](CHANGELOG.md) for the full history, or the
[releases page](https://github.com/patrickfox/a11ykit/releases).

Two behaviours of the live region that `announce()` uses are worth knowing about,
because both look odd if you inspect the DOM and neither is accidental:

- **The first announcement of a page session waits 100ms.** Screen readers only
  announce changes to a live region that was already in the accessibility tree,
  so creating the region and writing to it in one go announces nothing at all.
  Before this was fixed, the first `announce()` on any page was silently
  dropped, and every later one worked — which made it a confusing bug to chase.
- **A repeated message gets a trailing non-breaking space.** Screen readers
  suppress text they have just spoken, independently of the DOM, so announcing
  the same string twice was silent. The character is not spoken; it only makes
  consecutive announcements textually distinct.

Both values were measured across the screen readers listed above rather than
guessed, and the reasoning is recorded in the source next to the constants.

## Development

### Building the Project

```bash
# Install dependencies
npm install

# Run tests (required before build)
npm test

# Build all formats
npm run build

# Build without tests
npm run build:only

# Watch mode for development
npm run build:watch
```

### Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage

# CI mode (coverage + no watch)
npm run test:ci
```

The test suite includes:
- **277 tests** covering all functions
- **DOM manipulation testing** with jsdom
- **Focus management and event handling**
- **Accessibility-specific assertions**
- **Edge case handling** (missing elements, no parent nodes, etc.)
- **100% statement coverage**

#### Screen reader testing

jsdom verifies DOM state, not what a screen reader says. Behavior that only
assistive technology can confirm — whether the first announcement of a page
session is spoken, whether `polite` waits its turn, whether hidden content is
genuinely unreachable — is covered by a manual harness. The
[hosted version](https://a11ykit.a11yfox.com/test-manual/) is built from `master`.
To test local changes, run your own:

```bash
npm run test:manual   # builds, serves, and opens the harness
```

The server binds all interfaces so a Windows VM or a second machine can reach
it for NVDA and JAWS testing; the banner prints the address. Use
`-- --host 127.0.0.1` to keep it local.

Each case states what to do, what you should hear, and what specifically counts
as a failure, and the results export as a markdown table. See
[`test-manual/README.md`](test-manual/README.md).

### Project Structure

```
src/
├── access.ts              # Focus management
├── announce.ts            # Screen reader announcements
├── aria-hide.ts           # ARIA state management
├── prefers-reduced-motion.ts # Motion preference detection
├── tabindex-utils.ts      # Shared tabindex bookkeeping
└── index.ts               # Main exports

scripts/
├── serve-harness.mjs      # Dependency-free server for the manual harness
└── build-site.mjs         # Assembles the public harness site into public/

tests/
├── access.test.ts         # Focus management tests
├── announce.test.ts       # Announcement tests
├── announce-modal.test.ts # Announcements while a modal is open
├── announce-joining.test.ts # Joining and keys
├── configure-announce.test.ts # Delivery setting tests
├── aria-hide.test.ts      # ARIA state tests
├── prefers-reduced-motion.test.ts # Motion preference tests
├── harness-sync.test.ts   # Fails if an export has no manual test case
├── harness-smoke.test.ts  # Checks the manual harness drives the real bundle
└── setup.ts               # Test configuration

test-manual/               # Manual screen reader harness
├── index.html             # Test cases, run against dist/
└── README.md              # How to run it, and what to record

site/                      # Home page for a11ykit.a11yfox.com
vercel.json                # Static host config for the public site

dist/                      # Built files
├── a11ykit.esm.js        # ES Module (modern)
├── a11ykit.umd.js        # UMD (browser compatible)
├── a11ykit.umd.min.js    # Minified UMD  
└── types/                # TypeScript definitions
```

<a id="migrating-to-20"></a>

## Upgrading from 1.x

Upgrading from 2.0 to 2.1 needs no code changes. This section is for anyone still
on 1.x.

Since 2.0, `ariaHide()` and `ariaUnhide()` use the native
[`inert`](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert)
attribute. You call them the same way, but what they write to the DOM is
different.

| | 1.x | 2.0 and later |
|---|---|---|
| Attribute on the parent | `aria-hidden="true"` | `inert` |
| Focusable descendants | each given `tabindex="-1"` and `data-ogti` | untouched |
| Content added after hiding | stays in the tab order | covered automatically |
| Shadow DOM | not traversed | covered |

If you only call these functions and never look at the attributes they write, you
don't need to change anything. Otherwise:

**If your tests check for `aria-hidden`**, check for `inert` instead:

```diff
- expect(sidebar).toHaveAttribute('aria-hidden', 'true');
+ expect(sidebar).toHaveAttribute('inert');
```

**If you style hidden regions with `[aria-hidden="true"]`**, update the
selector:

```diff
- [aria-hidden="true"] { opacity: .5; }
+ [inert] { opacity: .5; }
```

**If your tests run in jsdom**, `ariaHide()` warns once and does nothing, because
jsdom doesn't support `inert`. Tests that check for either attribute will fail
unless you add the property yourself. This library's own tests do that in
[`tests/aria-hide.test.ts`](https://github.com/patrickfox/a11ykit/blob/master/tests/aria-hide.test.ts).

**If you need to support browsers without `inert`**, stay on 1.x and pin
`"^1.1.1"`. Later versions have no fallback, so `ariaHide()` warns once and does
nothing in those browsers.

## Browser Support

- **ES Module builds**: Modern browsers with ES2020+ support (Chrome 80, Safari 13.1, Firefox 74 and later)
- **`ariaHide()` / `ariaUnhide()`**: require `inert` — Chrome 102, Firefox 112,
  Safari 15.5 and later. On an older browser they warn once and do nothing.
  [`1.1.x`](https://github.com/patrickfox/a11ykit/releases/tag/v1.1.1) still
  ships the `aria-hidden` + `tabindex` implementation for those browsers, and
  remains supported
- **`announce()`**: works without `ariaNotify()`, except while a native modal or
  `inert` blocks the live region. See
  [Support for announcements during a modal](#support-for-announcements-during-a-modal)
- **UMD builds**: All browsers supporting ES5+ (IE11+)
- **TypeScript**: Full type definitions included
- **Source maps**: Available for all builds

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make changes with tests: `npm test`
4. Build the project: `npm run build`  
5. Submit a pull request

## License

MIT © Patrick Fox