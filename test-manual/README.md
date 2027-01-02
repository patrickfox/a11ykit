# Manual screen reader test harness

The jsdom suite verifies DOM state. It cannot verify what a screen reader
actually says, and some of A11yKit's most important behavior is only observable
that way — a dropped first announcement, whether `polite` really waits its turn,
whether hidden content is genuinely unreachable. This page covers that gap.

## Running it

```bash
npm run test:manual
```

That builds the bundle, starts a server, and opens the page. If you have
already built and just want the server back:

```bash
npm run test:manual:serve
```

Options pass through after `--`:

```bash
npm run test:manual -- --port 3000   # start from a different port
npm run test:manual -- --no-open     # don't open a browser
```

The page must be served over HTTP — ES modules do not load from `file://`, so
opening the file directly will not work.

The server is a dependency-free Node script (`scripts/serve-harness.mjs`). It
picks the next free port if yours is taken, serves only `test-manual/`, `dist/`
and `package.json`, and sends `no-store` so a rebuild is never masked by a
cached module.

**It does not auto-reload, on purpose.** The first case depends on a controlled
page load, so a reload you did not ask for would silently invalidate it — and an
unexpected reload is disruptive when a screen reader is mid-sentence. After
changing the library, run `npm run build:only` and reload the page yourself.

## Publishing it

The harness is published at <https://a11ykit.a11yfox.com/test-manual/>, which
deploys from `master`. It builds as a standalone static site, so someone who has not
cloned the repo can run it. That is the point of publishing it: when a new
screen reader version breaks something, a reporter can be pointed at a URL
rather than at a clone and a build step.

```bash
npm run build:site
```

That builds the bundle, runs the full suite, then assembles `public/` — the
harness, `dist/a11ykit.esm.js`, and a `package.json` carrying only the name and
version the page reads. The host runs the same command, so **a deploy fails if
any test fails**, `harness-sync` included. The page cannot go out covering a
version of the API it has fallen behind.

The output mirrors the repo's layout instead of flattening the harness to the
web root. The page loads `../dist/a11ykit.esm.js`, and `harness-sync.test.ts`
asserts that exact path — rewriting it here would mean editing the test whose
job is to prove the page runs against the shipped artifact. The harness is
served at `/test-manual/`, and the home page in `site/` at `/`. Keep the harness
there: published READMEs link to it.

The initialization rig is **not** published. It is a research instrument rather
than a test, it deliberately does not import the library, and the bug it
investigates is fixed and shipped — publishing it invites runs whose results no
longer map to anything. Set `INCLUDE_RESEARCH_RIG` in `scripts/build-site.mjs`
to change that. While it is excluded, the build rewrites the link to it on the
main page to point at the source on GitHub, and fails loudly if the surrounding
prose changes enough that the rewrite stops matching.

### Sending a run back

**File as GitHub issue** opens a new issue prefilled with the report, titled
with the screen reader, the browser, and how many cases failed. The environment
fields and the library version travel with it, which is most of what separates
an actionable screen reader report from a description of a mystery.

A long run can exceed the URL length GitHub accepts. Above a conservative
ceiling the button copies the report to the clipboard and links to a blank issue
instead, rather than sending the tester to an error page with their run lost. A
full 17-case run with short notes is about 3KB, well inside the limit.

The button adds no live region, and it must not. `harness-sync.test.ts` forbids
one anywhere on this page, because anything the harness announces is
indistinguishable from A11yKit's own output. Messages are surfaced by moving
focus to them instead.

## Testing from a VM or a second machine

Cross-screen-reader testing usually means Windows for NVDA and JAWS, so the
server binds all interfaces by default. The startup banner prints the address
to use:

```
  From another device or VM on this network:

    http://192.168.1.209:8080/test-manual/
```

`localhost` will not work from the VM — there it means the VM itself. Use the
host machine's LAN address, as printed.

- **Parallels, VMware, UTM** (shared or bridged networking): the LAN address
  above works as-is.
- **VirtualBox with NAT**: the host is reachable at `10.0.2.2` instead, so use
  `http://10.0.2.2:8080/test-manual/`.
- macOS may ask whether `node` should accept incoming connections the first
  time. It has to be allowed, or the VM cannot connect.

To keep the server on this machine only:

```bash
npm run test:manual -- --host 127.0.0.1
```

**Results are stored per origin.** `http://localhost:8080` and
`http://192.168.1.209:8080` are different origins, so each keeps its own
verdicts and environment fields — even in the same browser on the same machine.
That is usually what you want, since a VM run is a different environment
anyway, but it does mean switching between the two URLs on one machine will
appear to lose your results. They are not gone; they belong to the other origin.
Generate and copy the report before switching.

## How it works

The harness imports `../dist/a11ykit.esm.js`, the artifact that actually ships.
Testing `src/` through a bundler would verify something no consumer receives,
and it would not catch a packaging regression. As a side effect, this page is a
live check on the no-build CDN path documented in the README: if the ESM bundle
ever grows a bare specifier, the page stops loading.

Cases are numbered by API surface — `1.x` for `announce()`, `2.x` for
`access()`, and so on — so a result can be referred to by number rather than by
quoting its title. The numbers come from position, not from anything written
down, so inserting a case renumbers the ones after it rather than leaving a gap.

Each case states three things:

- **Do** — the action to take
- **Expect** — what you should hear
- **Fails if** — the specific symptom that means it is broken

That last line matters most. Without it, silence is ambiguous: you cannot tell a
bug from a screen reader that simply had nothing to say.

Results are kept in `localStorage`, so a reload does not lose your run. **Generate
markdown report** produces a table you can paste straight into an issue.

## Two things to know before you run it

**Work top to bottom, on a fresh load.** The first case tests whether the very
first announcement of a page session is spoken (issue #15). The live region is
created on first use, and several screen readers ignore mutations to a region
that was not already in the accessibility tree. Once anything has announced, the
case is no longer meaningful — the harness detects this and disables it, telling
you to reload.

**The harness is deliberately silent.** It declares no live regions of its own
and never announces its own state changes, so anything you hear comes from
A11yKit rather than the page around it. `tests/harness-sync.test.ts` enforces
this; please keep it true when adding cases.

## The live region initialization rig

<http://localhost:8080/test-manual/announce-init.html>

A separate, focused rig for one question: why the first
`announce()` of a page session is silent, and which fix works on real assistive
technology.

It exists because the reports so far are ambiguous in a way that changes the
fix. Every observed success involved a **manner change** — polite → assertive,
or assertive → polite. Two explanations fit:

- **Ordinality.** The region must be in the accessibility tree before any
  content write. Predicts the second announcement speaks in *every* sequence,
  including polite → polite.
- **The `aria-live` change.** Each call sets `aria-live` to `off` and back, so
  same-manner is `polite → off → polite`, which nets to no change once the AT
  coalesces the task. Predicts same-manner sequences fail on the second call
  too — a worse bug than issue #15 describes, since consecutive same-manner
  announcements are the common case.

**Part 1** runs four sequences against the unchanged implementation.
polite → polite is the deciding one.

**Part 3** tackles a separate failure: announcing the same string twice in a row
is silent on Chromium while working on WebKit and Gecko. It is not a missing DOM
change — the region empties itself after 500ms, so the second write genuinely
changes the content from empty to text. Something above the DOM suppresses text
it just spoke. Each variant pre-registers the region so registration is not a
factor, then asks only whether a second, identical announcement is heard.

**Part 2** tests candidate fixes. The last variant, *Proposed fix — two calls in
one task*, is the actual shape of the intended change rather than an isolated
timing probe: lazy creation, a macrotask before the first write, and a one-slot
queue. It makes two `announce()` calls in the same task, before the region has
registered, and asks which message you heard. Hearing the **first** one means
the queue replayed a stale message — an ordering bug — which is why it offers a
three-way verdict instead of spoke/silent.

The rest of Part 2 tests: deferring the content write by a frame, two
frames, or a macrotask; creating the region empty at load; cycling `aria-live`
during init; priming the region and clearing it; and two static regions with no
toggling at all. Each variant is marked for whether it is compatible with
`sideEffects: false`, since anything done at module load is not.

Each test needs a page with no live region on it, so selecting one reloads the
page. Run it, record what you heard, pick the next. The generated report reads
the result back for you and names the cheapest fix that works.

This page deliberately does not import the library — each variant is
implemented inline, because the point is to choose an implementation before
changing `src/announce.ts`.

## Verified results

The fix in `src/announce.ts` was chosen from these runs. `announce()` defers its
first write by 100ms; every later call is synchronous.

| Strategy | Chromium macOS / VO | WebKit macOS / VO | Chrome Win 11 / NVDA |
|---|---|---|---|
| Baseline (write on creation) | silent | silent | silent |
| One animation frame | silent | silent | silent |
| Two animation frames | spoke | spoke | spoke |
| Next macrotask (0ms) | spoke | **silent** | spoke |
| 100ms | spoke | spoke | spoke |
| Shipped fix, two calls in one task | — | — | spoke, correct message |

Tested with VoiceOver on macOS 26 (Safari 26, Chrome, Brave) and NVDA 2026.2
with Chrome on Windows 11. The shipped 100ms fix is additionally confirmed on
JAWS, which passes every case in the main harness.

WebKit is the outlier. A macrotask is sufficient everywhere else, so shipping
`setTimeout(0)` would have looked correct on two of the three pairings and been
silent in Safari. Two animation frames also works everywhere, but
`requestAnimationFrame` is paused in background tabs where it may never fire,
so the timeout is the safer primitive.

Part 1 was identical on all three: every manner sequence is silent on the first
announcement and speaks on the second, so the cause is ordinality rather than
the `aria-live` toggle.

One result is unexplained: *Empty region created at page load* was silent under
NVDA while *Two static regions* spoke, even though the two are mechanically
near-identical — both append an empty region with `aria-live` set at load and
then write `textContent` directly. A divergence between them is more likely a
missed announcement during a manual run than a real platform difference. It does
not affect the shipped fix, which creates the region lazily. Worth a re-run if
anyone revisits eager creation.

## 2.0 verification run

VoiceOver with Brave 1.94 on macOS, against the 2.0.0 build. Every case in the
main harness passes, re-confirmed after `ariaHide()` was simplified to require
`inert` outright.

The case worth calling out is *Content added after hiding is covered too*. It
was written as a deliberate expected failure to make the `inert` migration
measurable, and passes on 2.0 with no change to what it asks the tester to do —
so `inert` is confirmed working with a real screen reader, which is the one
thing jsdom cannot establish.

*The same message announced twice is spoken twice* failed on this run and was
fixed: a synchronous clear-and-rewrite of the same string is not a mutation, so
nothing was announced. Notably JAWS passed that case while VoiceOver failed it.

## 2.1 verification run

VoiceOver with Safari 27.3.1 on macOS 27.3.1 passes group 1, ordinary
announcements. In *Markup in a message is read as literal text* it said the tag
names without the angle brackets, which is a pass: the tags arrived as text.
Groups 6 and 7 are under *announce() inside a modal dialog* and
*configureAnnounce()* below. Groups 2 to 5 were not run, because the code they
cover has not changed since 2.0.0.

## The announcement burst rig

<http://localhost:8080/test-manual/announce-burst.html>

A focused rig for one question: what happens when several `announce()` calls
land within a few milliseconds of each other, and could they be queued so every
message is spoken? Today each write replaces the region's text, so a message
overwritten 50ms later may never be spoken.

A queue in the library cannot know when a screen reader has finished speaking.
No event reports it, and users run speech at very different rates. The
question is whether the library needs to know. Screen readers keep their own
speech queue, which is what `polite` is for, so the library may only need to
make sure each message reaches the screen reader as a distinct change.

**Part 1** tests that assumption directly. A long message is written, then a
short one a full second later: long after the first write has registered, but
while it is still being spoken. If the first message finishes, the screen reader
queues polite speech on its own. It is run four ways: replacing the text as
shipped, replacing it with the 500ms clear disabled, appending a child element,
and writing to a second region. The shipped clear empties the region before the
second message arrives, so a cut-off under *Replace* could come from the clear
or from the second write. *Replace, never cleared* tells the two apart. Speech rate matters
here, so the environment fields record it.

**Part 2** sends three messages in the same task and 50ms apart, through five
strategies:

| Strategy | How it delivers |
|---|---|
| Replace (shipped) | One region, each write replaces `textContent` |
| Append | One region, each message appended as its own child |
| Alternate two regions | Round-robin, so the third replaces the first |
| Spaced queue (250ms) | Replace writes, released at least 250ms apart |
| Coalesce (150ms window) | Messages within 150ms joined into one write |

The tester records which messages were heard completely, whether any were cut
off, and the order. The report lists the strategies that delivered all three in
order at both timings.

### ariaNotify() rows

Both parts also run three strategies that use no live region at all, sending
each message with `document.ariaNotify()`:

| Strategy | Parts | How it delivers |
|---|---|---|
| ariaNotify — normal | 1, 2 | `{ priority: "normal" }`, one call per message |
| ariaNotify — high | 1, 2 | `{ priority: "high" }`, expected to interrupt |
| ariaNotify — normal, coalesced | 2 | Messages within 50ms, 100ms or 150ms joined, then one call |

They share tables with the live region strategies so one run compares both.
The question they answer is whether `ariaNotify()` can replace the live region
as `announce()`'s transport, and whether it still needs coalescing on top. They
are disabled where the browser does not implement `ariaNotify()`, and the
report records whether it did. Browser support is not screen reader support:
the browser can dispatch a notification that the screen reader never speaks,
so each pairing still has to be measured.

When `announce()` joins messages, it does so over 150ms, so they are spoken at least
that late. The 50ms and 100ms rows show whether a shorter wait would do. Once every
window has been run, the report names the shortest that delivered all three messages
at both timings. The slower burst takes 100ms to arrive, so expect the 50ms window to
split it: that row shows what a listener loses when a window is too short. The 100ms
window closes just as the last message arrives, so timing can go either way. Run that
row a few times before trusting a pass. If a shorter window works on every pairing,
150ms can come down.

High priority is there to confirm the priority setting is honored at all. If
normal and high sound the same, the report says so.

### Part 3: inside a modal (issue #34)

A live region in `document.body` is not announced while a modal is open (see
*announce() inside a modal dialog* below). `ariaNotify()` needs no region, but it
is always called on a node, and a browser may drop a notification whose node the
modal has made unreachable. Part 3 finds out which call target still speaks:

| Modal | Call target |
|---|---|
| Native `<dialog>` | Live region in `document.body`, the shipped setup and the control |
| Native `<dialog>` | `document` |
| Native `<dialog>` | A `<p>` in the inert background |
| Native `<dialog>` | The `<dialog>` itself |
| Native `<dialog>` | `document`, after the dialog closes |
| `aria-modal` pattern | `document` |
| `aria-modal` pattern | A `<p>` inside the `aria-hidden` app root |
| `aria-modal` pattern | The `role="dialog"` panel |

Every message uses `high` priority, matching the `assertive` calls in group 6.
Record each result after closing the modal, since a native modal blocks the
verdict buttons. The report states whether `document` is enough, or whether
`announce()` has to call `ariaNotify()` on the open modal. Running the live
region control in the same session means a run that does not reproduce #34 says
so, and doesn't pass as a fix.

### Part 4: sending a joined message

Each question compares the rows that share it, apart from repeats, which is one row.

| Case | What it does | What the result decides |
|---|---|---|
| Joined with a space | Three messages with no punctuation, sent as one | The control. If it already has clear pauses, added periods do nothing on this pairing |
| Joined with a period and a space | The same three, with a period after the first two | Whether to keep adding periods. Clear pauses only here means they are needed; hearing "period", "dot" or "full stop" means they do harm |
| The same message twice | Two identical `ariaNotify()` calls, 4 seconds apart, so the first has finished | Whether `ariaNotify()` needs the repeat handling the live region has. It does if the second is silent. Hearing both covers slow repeats only. This row also shows whether `ariaNotify()` is spoken at all without a focus move, so run it before the focus rows |
| Region emptied after 500ms | One long message through the live region, cleared as shipped | Whether the 500ms clear is long enough. A joined message is longer than most, so a cut-off here affects bursts that fall back to the live region |
| Region never emptied | The same message with no clear | The control. If this is cut off too, the clear is not the cause |
| Sent in the same task as the focus move | Moves focus to a button and calls `ariaNotify()` at once | Whether a focus change drops or interrupts a message sent at the same moment |
| Sent 150ms after the focus move | The same, 150ms later, which is when `announce()` would send it if it is joining messages | Whether `announce()` is affected in practice. If only the same-task row fails, the wait already avoids the problem |

### Part 5: mixed priorities

Parts 1 and 2 give every message the same priority, so they can't show what priority
changes. Each of these starts with the long message from Part 1. The next one arrives a
second later, while the first is still being spoken.

| Case | What the result shows |
|---|---|
| `ariaNotify()`: normal, then high | Whether an urgent message cuts off an ordinary one |
| Live region: polite, then assertive | The same, to compare with |
| `ariaNotify()`: high, then normal | Whether an ordinary message can cut off an urgent one |
| Live region: assertive, then polite | The same, to compare with |
| `ariaNotify()`: high, while a normal one is waiting | Whether an urgent message jumps ahead. The two are sent 200ms apart, because NVDA can drop notifications sent together |

Live region messages in Parts 1, 2 and 4 are polite. Assertive appears only in Part 5 and
in Part 3's control.

Like the initialization rig, it implements each strategy inline and does not
import the library; *Replace* copies how `src/announce.ts` writes once its
region is registered. Unlike that rig, it is published with the site, so that
others can run it on more pairings.

### Burst rig results

Run between 2026-12-31 and 2027-01-01 with VoiceOver and Brave on macOS 26.7.3,
VoiceOver and Safari 27.3.1 on macOS 27.3.1, and NVDA 2026.3.3 and JAWS
2026.2608.25 with Chrome 159 on Windows 11.

| | VO / Brave | VO / Safari | NVDA / Chrome | JAWS / Chrome |
|---|---|---|---|---|
| A later polite message, live region | interrupts | waits | waits | waits |
| A later message, `ariaNotify()` | interrupts | interrupts | waits | waits |
| Three `ariaNotify()` calls, same task | 1 heard | 1 heard | 2 heard | 3 heard |
| Three `ariaNotify()` calls, 50ms apart | 1 heard | 1 heard | 3 heard | 3 heard |
| The same, joined over 50ms | 1 heard | 1 heard | 3 heard | 3 heard |
| The same, joined over 100ms or 150ms | 3 heard | 3 heard | 3 heard | 3 heard |
| `document.ariaNotify()` in a native dialog | spoke | spoke | spoke | spoke |
| Joined without added periods | run together | run together | run together | run together |
| Joined with added periods | clear pauses | clear pauses | clear pauses | clear pauses |
| The same message twice, 4 seconds apart | both heard | both heard | both heard | both heard |
| Long message, region emptied after 500ms | finished | finished | finished | finished |
| Sent in the same task as a focus move | **lost** | heard | heard | heard |
| Sent 150ms after a focus move | heard | heard | heard | heard |
| `ariaNotify()`: high after normal | not run | interrupts | not run | not run |
| `ariaNotify()`: normal after high | not run | interrupts | not run | not run |

The last two rows were run in Safari on a separate page, before Part 5 was added. The rest
of Part 5 hasn't been run.

What they decided:

- **Joining stays at 150ms.** 50ms loses messages. 100ms worked, but was not tested
  with a focus move, which loses a message sent at once in Brave.
- **Added periods stay.**
- **`ariaNotify()` gets no repeat handling.** Repeats closer than 4 seconds were not
  tested.
- **Priority made no audible difference** on any pairing when every message had the same
  one. In Safari it made none when they were mixed either: a normal message cut off a
  high one.
- **The live region stays the default outside modals.** In Safari it lets the
  current message finish, and `ariaNotify()` does not.

## announce() inside a modal dialog

`announce()` appends its live region to `document.body`. A modal dialog puts
everything outside itself beyond reach of assistive technology, so the region a
message lands in is exactly the part of the page the modal has taken away. A
form inside a modal announcing its own validation errors is the ordinary case,
which is what makes this worth measuring rather than reasoning about.

Group 6 covers it. 6.1 to 6.4 use a native `<dialog>` opened with
`showModal()`, where the browser enforces the blocking. 6.5 to 6.7 use the
`role="dialog" aria-modal="true"` pattern most modal libraries still ship,
where the author does it by hand. 6.8 and 6.9 go back to a native `<dialog>` to
check keys and joined announcements.

| Case | 2.0.0, Brave / VO | 2.1, Safari / VO | 2.1, Chrome / NVDA | 2.1, Chrome / JAWS |
|---|---|---|---|---|
| 6.1 Region created before the modal | **silent** | spoke | spoke | not run |
| 6.2 First `announce()` while modal open | **silent** | spoke | spoke | spoke |
| 6.3 Announce after the modal closes | spoke | spoke | spoke | spoke |
| 6.4 Region placed inside the dialog | spoke | spoke | spoke | spoke |
| 6.5 `aria-hidden` background, region outside it | **silent** | **silent** from the keyboard, spoke with the mouse | spoke | spoke |
| 6.6 `aria-hidden` background, region inside it | silent, then spoke once revealed | silent, then spoke once revealed | silent, then spoke once revealed | silent, then spoke once revealed |
| 6.7 `aria-modal` only, nothing hidden | not run | **silent** from the keyboard, spoke with the mouse | spoke | spoke |
| 6.8 Only the latest announcement for a key | not run | as expected | as expected | as expected |
| 6.9 Announcements made close together | not run | all heard | all heard | all heard |

Versions for 2.1: VoiceOver with Safari 27.3.1 on macOS 27.3.1, NVDA 2026.3.3 and
JAWS 2026.2608.25 with Chrome 159 on Windows 11. The 2.0.0 run was on macOS, and
its exact versions were not recorded. Brave has not been run again with 2.1. The
JAWS run predates the instruction to press Submit from the keyboard, so how 6.5
and 6.7 were pressed there is unknown.

2.1 uses `document.ariaNotify()` while a native dialog blocks the live region,
which is why 6.1 and 6.2 now speak. The findings below are about the live region.

**A region in `document.body` is not announced while a modal is open, and the
same region inside the dialog is.** 6.1 is the tightest evidence: the priming
message was heard and the message from inside the dialog was not, same region
and same call, with nothing changed but the modal.

**This is not only a native `<dialog>` problem.** 6.5 failed too, and `aria-hidden`
cannot explain that one — the region sits in `document.body`, outside the
subtree that was hidden, and `aria-hidden` does not affect non-descendants.
That leaves `aria-modal="true"`, which is specified to make assistive
technology treat everything outside the dialog as unavailable. 6.7 confirms it
for VoiceOver with Safari: nothing was hidden, and the region was still silent from
the keyboard.

**6.3 passing rules out the worse version of this bug.** `announce()` marks the
region registered once its 100ms timer fires, whether or not the region was
reachable when it did, so a single modal could in principle have left the page
silent for the rest of the session. It does not. The region is suppressed while
the modal is up and recovers on its own afterwards.

### The workaround, and its limit

`announce()` adopts an existing `#announce-this` instead of creating its own, so
placing that element inside the dialog works today with no change to the
library. That is what 6.4 measures. Set `aria-live` on it before adding it:
VoiceOver with Safari 27.3.1 stayed silent, even on later announcements, when
`announce()` was left to set it on a plain `<div>`, and spoke when it was there
from the start. 6.6 is the limit: a region inside a subtree
the author later hides goes silent again. Containment decides this, not the
dialog.

Since 2.1 the workaround is only needed in browsers without
`document.ariaNotify()`. Moving the region into the open modal from the library was
considered and rejected. See [#34](https://github.com/patrickfox/a11ykit/issues/34).

### Press buttons from the keyboard

In 6.5, 6.7 and 7.2, press Submit from the keyboard. With VoiceOver and Safari
27.3.1, a live region outside an open `aria-modal` dialog was silent when Submit
was pressed with Enter and heard when it was clicked with the mouse. Waiting a
second before announcing made no difference. Focus may be why, since clicking a
button in Safari doesn't focus it, but that hasn't been tested.

## Browsers without inert

2.0 requires `inert`. On an older browser `ariaHide()` warns once and does
nothing, so cases 3.1 to 3.4 will fail there by design — that is the library
telling you to use 1.1.x rather than silently leaving content reachable.

## Expected failures

None. The *content added after hiding* case was the standing exception through
1.x, where `ariaHide()` took a one-time snapshot and anything rendered into the
subtree afterwards stayed tabbable. 2.0 builds on `inert`, which the browser
enforces continuously, and the case now passes.

## Coverage worth recording

Behavior varies more across screen reader and browser pairings than across
operating systems. A useful run covers:

| Screen reader | Browser |
|---|---|
| NVDA | Firefox, Chrome |
| JAWS | Chrome |
| VoiceOver (macOS) | Safari |
| VoiceOver (iOS) | Safari |

Live region handling is the least consistent area between them, which is exactly
what most of these cases exercise.

## configureAnnounce()

Group 7 covers it. The setting stays on until the page reloads, so run this group
last and reload before running any other case. 7.1 to 7.3 pass with VoiceOver and
Safari 27.3.1, NVDA 2026.3.3 and JAWS 2026.2608.25. 7.2 is the fix for the silence
in 6.5 and 6.7, and was confirmed from the keyboard in Safari.

## Adding a case

Add an entry to the `CASES` array in `index.html`, **next to the other cases for
the same API**. Numbering follows array order, so a case placed away from its
group starts a second group with the same heading — which is how the duplicate
`access` section was spotted. Every case needs an `api` field naming the export
it exercises. `tests/harness-sync.test.ts` fails the
build if a public export has no case, so a new function in `src/index.ts`
cannot ship without one — that guard is what keeps this page from going stale.

`tests/harness-smoke.test.ts` separately loads this page against the built
bundle and checks the buttons still drive the library, so the harness cannot rot
into a page that renders but does nothing.
