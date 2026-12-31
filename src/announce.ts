type Manners = 'polite' | 'assertive';
type Announcement = { message: string; manners: Manners; key?: string };

export interface AnnounceOptions {
  /**
   * Marks announcements about the same thing, such as a changing result count.
   * When announcements are being joined, a later one replaces an earlier one
   * with the same key, so only the latest is heard. Otherwise it has no effect.
   * An empty key is the same as none.
   */
  key?: string;
}

const ANNOUNCER_ID = 'announce-this';
const ANNOUNCER_STYLE =
  'position:absolute;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden;';

/** How long a message stays in the region before it is cleared. */
const CLEAR_DELAY = 500;

/**
 * How long to wait after creating the live region before writing to it.
 *
 * Screen readers only announce mutations to a live region that was already in
 * the accessibility tree when the mutation happened. Creating the region and
 * writing to it in the same task announces nothing at all: the AT sees a node
 * appear with content already inside it, which is an insertion, not a change
 * to a live region. That is why the first announce() of a page session was
 * silent while every later one worked.
 *
 * The delay was measured rather than guessed:
 *
 *                          Chromium      WebKit        Chromium
 *                          macOS / VO    macOS / VO    Win 11 / NVDA
 *   one animation frame      silent        silent        silent
 *   two animation frames     spoke         spoke         spoke
 *   next macrotask (0ms)     spoke        SILENT         spoke
 *   100ms                    spoke         spoke         spoke
 *
 * (VoiceOver on macOS 26 with Safari 26 and Chrome; NVDA 2026.2 with Chrome
 * on Windows 11.) WebKit is the outlier: a macrotask is enough everywhere
 * else, so shipping setTimeout(0) would have looked correct on two of the
 * three pairings and been silent in Safari.
 *
 * The 100ms value is additionally confirmed on JAWS, which announces correctly
 * across the manual harness.
 *
 * A timeout is used rather than two animation frames because
 * requestAnimationFrame is paused in background and hidden tabs, where it may
 * never fire — an announcement that is never spoken is a worse failure than
 * one delayed by 100ms, which is below the perceptual threshold for speech
 * onset and is paid once per page session.
 *
 * Only the first announcement waits for this. Once the region is registered,
 * later messages are written to it without this delay.
 */
const REGISTRATION_DELAY = 100;

const isValidManners = (value: any): value is Manners => {
  return value === 'polite' || value === 'assertive';
};

/**
 * Appended to every other repeat of the same message, so two consecutive
 * announcements are never the same string.
 *
 * Screen readers suppress text they have just spoken, independently of the DOM.
 * The region empties itself 500ms after each announcement, so a later repeat is
 * a genuine change from empty to text — and is still dropped. Nothing done to
 * the DOM alone fixes it: measured on VoiceOver with Brave, writing the same
 * string again, emptying and rewriting it on a later task, cycling aria-live
 * off and back, and replacing the child node were all silent. Alternating two
 * live regions appeared to work but only gives each region one pass before it
 * hits the same suppression.
 *
 * A non-breaking space is used rather than a zero-width space, which was also
 * measured and also silent — U+200B is treated as formatting and stripped from
 * the accessible name, while U+00A0 counts as content. It is not spoken.
 */
const REPEAT_MARKER = '\u00a0';

let clearTimer: number | null = null;
let registrationTimer: number | null = null;
let lastMessage: string | null = null;
let markerApplied = false;
let pending: Announcement | null = null;

/**
 * The region we have already waited for, compared by identity so that a region
 * removed from the DOM — a test resetting document.body, a framework tearing
 * down — is correctly treated as needing to register again.
 */
let registered: HTMLElement | null = null;

const writeMessage = (announcer: HTMLElement, { message, manners }: Announcement): void => {
  // Alternate, rather than always append: two repeats in a row would otherwise
  // both end in the marker and be identical to each other again.
  markerApplied = message === lastMessage ? !markerApplied : false;
  lastMessage = message;

  announcer.setAttribute('aria-live', manners);
  announcer.textContent = markerApplied ? message + REPEAT_MARKER : message;

  if (clearTimer) {
    clearTimeout(clearTimer);
  }
  clearTimer = window.setTimeout(() => {
    announcer.textContent = '';
    clearTimer = null;
  }, CLEAR_DELAY);
};

/** Not in TypeScript's DOM types yet. */
type NotifyingDocument = Document & {
  ariaNotify?: (message: string, options?: { priority: 'normal' | 'high' }) => void;
};

/**
 * Whether an open native modal, or `inert`, keeps screen readers from the live
 * region.
 *
 * With stacked modals, a region inside the top one is reported as blocked
 * because of the one beneath. That is harmless: ariaNotify() still speaks.
 */
const isBlocked = (announcer: HTMLElement): boolean => {
  const inert = announcer.closest('[inert]');
  try {
    const modals = Array.from(document.querySelectorAll('dialog:modal'));
    return (
      modals.some((modal) => !modal.contains(announcer)) ||
      // A modal escapes the inertness of its ancestors, so `inert` only counts
      // when it is on or inside the modal, or when there is no modal.
      (!!inert && !modals.some((modal) => modal !== inert && inert.contains(modal)))
    );
  } catch {
    // `:modal` is not supported here (jsdom, for one). An announcement must
    // never throw because of that, so carry on as if no modal were open.
    return !!inert;
  }
};

/** How long to collect announcements before sending them as one. */
const JOIN_WINDOW = 150;

let batch: Announcement[] | null = null;

type Transport = 'ariaNotify' | 'live-region';

export interface AnnounceConfig {
  /**
   * - `'ariaNotify'` joins every announcement and sends it through
   *   `document.ariaNotify()`, or through the live region where the browser
   *   doesn't support that. Use it for custom `aria-modal` dialogs, which can't
   *   be detected reliably.
   * - `'live-region'` never uses `ariaNotify()`. Use it where a browser accepts
   *   `ariaNotify()` calls but doesn't speak them. Announcements are
   *   then silent while a native modal or `inert` blocks the live region.
   */
  transport: Transport;
}

let transport: Transport | undefined;

/**
 * Chooses how announcements are delivered across the app. Optional: call it once
 * at startup. Unrecognized values are ignored.
 *
 * Without it, announcements use the live region, or `ariaNotify()` when a native
 * modal or `inert` blocks the live region.
 */
export const configureAnnounce = (config: AnnounceConfig): void => {
  const value = config?.transport;
  if (value === 'ariaNotify' || value === 'live-region') {
    transport = value;
  }
};

const canNotify = (region: HTMLElement): boolean =>
  !!(document as NotifyingDocument).ariaNotify &&
  (transport ? transport === 'ariaNotify' : isBlocked(region));

/** Finds the live region, creating it if the page doesn't have one. */
const ensureRegion = (manners: Manners): HTMLElement => {
  let region = document.getElementById(ANNOUNCER_ID) as HTMLElement | null;

  if (!region) {
    region = document.createElement('div');
    region.id = ANNOUNCER_ID;
    region.setAttribute('style', ANNOUNCER_STYLE);
    // Set before insertion so the region enters the accessibility tree already
    // marked live, rather than being upgraded a moment later.
    region.setAttribute('aria-live', manners);
    document.body.appendChild(region);

    registered = null;
    pending = null;
    lastMessage = null;
    markerApplied = false;
    if (registrationTimer) {
      clearTimeout(registrationTimer);
      registrationTimer = null;
    }
  }

  return region;
};

const announceInRegion = (region: HTMLElement, announcement: Announcement): void => {
  if (registered === region) {
    writeMessage(region, announcement);
    return;
  }

  // Hold the message until the region has had time to register. Calls made in
  // the meantime replace it rather than queueing, matching the
  // replace-don't-accumulate behaviour of a single shared region — announcing
  // a stale message after the caller has already moved on would be worse than
  // dropping it.
  region.setAttribute('aria-live', announcement.manners);
  pending = announcement;

  if (registrationTimer === null) {
    registrationTimer = window.setTimeout(() => {
      registrationTimer = null;
      const el = document.getElementById(ANNOUNCER_ID) as HTMLElement | null;
      const queued = pending;
      pending = null;
      if (!el || !queued) {
        return;
      }
      registered = el;
      writeMessage(el, queued);
    }, REGISTRATION_DELAY);
  }
};

/**
 * Sentence punctuation at the end of a message, in common scripts, along with
 * any closing quotes or brackets after it. The second set includes opening
 * quotes that some languages close with, such as German.
 *
 * Written out because `\p{Sentence_Terminal}` can't be compiled for the ES5 build.
 */
const ENDS_SENTENCE =
  /[.!?\u2026\u203c\u203d\u2047-\u2049\u3002\uff0e\uff61\uff01\uff1f\u061f\u06d4\u0964\u0965\u0589\u1362\u1367\u104b\u17d4][\s"')\]}\u00ab\u00bb\u2018-\u201f\u2039\u203a\u3009\u300b\u300d\u300f\u3011\u3015\uff09\uff3d\uff63]*$/;

const sendBatch = (): void => {
  // Assertive ones first: 'assertive' sorts before 'polite', and the sort keeps
  // the order made within each.
  const announcements = batch!.sort((a, b) =>
    a.manners === b.manners ? 0 : a.manners < b.manners ? -1 : 1
  );
  batch = null;

  const manners = announcements[0].manners;
  // Every message but the last gets a period, unless it already ends a
  // sentence, so that there is a pause before the next one.
  const message = announcements
    .map(({ message: text }, i) =>
      i === announcements.length - 1
        ? text
        : text.trim() + (ENDS_SENTENCE.test(text) ? ' ' : '. ')
    )
    .join('');

  // Decided now, not when the batch started: a modal may have closed since, or
  // the setting changed.
  const region = ensureRegion(manners);
  if (canNotify(region)) {
    // Called on the document because calls on elements behind a modal are silent.
    (document as NotifyingDocument).ariaNotify!(message, {
      priority: manners === 'assertive' ? 'high' : 'normal'
    });
  } else {
    announceInRegion(region, { message, manners });
  }
};

/**
 * Asks screen readers to speak a message, without moving focus.
 *
 * Uses a live region. When a native modal or `inert` blocks the live region and
 * the browser supports `document.ariaNotify()`, uses that instead, and joins
 * announcements made within 150ms so that none cuts another off. To choose one
 * way for the whole app, see `configureAnnounce()`.
 *
 * @param message - The text to speak. Markup is treated as literal text.
 * @param manners - `'polite'` (the default) or `'assertive'`.
 * @param options - When announcements are being joined, `key` keeps only the latest
 * of those that share it.
 * @returns The live region, which stays empty when `ariaNotify()` is used.
 * **Deprecated:** the return value will be removed in a future release. Don't rely on it.
 */
export const announce = (
  message: string,
  manners?: string,
  options?: AnnounceOptions
): HTMLElement => {
  const validManners: Manners = isValidManners(manners) ? manners : 'polite';
  const region = ensureRegion(validManners);

  if (!batch && transport !== 'ariaNotify' && !canNotify(region)) {
    announceInRegion(region, { message, manners: validManners });
    return region;
  }

  // Plain JavaScript callers can pass anything, so make sure of a string.
  const text = message == null ? '' : String(message);
  if (text.trim()) {
    if (!batch) {
      // Drops a message still waiting for the region to register, as a later
      // announcement always has. `registered` is left alone, so a region created
      // here still gets its delay before it is first written to. When the batch
      // is bound for the region, the waiting message is kept: dropping it would
      // put off registration, and a steady stream would never be heard.
      if (canNotify(region)) {
        pending = null;
      }
      batch = [];
      window.setTimeout(sendBatch, JOIN_WINDOW);
    }
    const key = options?.key;
    batch = batch.filter((earlier) => !key || earlier.key !== key);
    batch.push({ message: text, manners: validManners, key });
  }

  return region;
};
