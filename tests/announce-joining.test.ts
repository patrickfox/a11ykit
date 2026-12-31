import { announce } from '../src/announce';

/**
 * Joining a burst of announcements while the live region is blocked.
 *
 * As in announce-modal.test.ts, ariaNotify() and `:modal` are stand-ins. That
 * the joined message is actually spoken in full is for the burst rig to show.
 */
const WINDOW = 150;
const REGISTRATION_DELAY = 100;

let ariaNotify: jest.Mock;
let dialog: HTMLElement;

const region = (): HTMLElement => document.getElementById('announce-this')!;
const sent = (): unknown[] => ariaNotify.mock.calls;
const closeModal = (): void => dialog.removeAttribute('data-modal');
const openModal = (): void => dialog.setAttribute('data-modal', '');

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '<dialog open data-modal></dialog>';
  dialog = document.querySelector('dialog')!;

  ariaNotify = jest.fn();
  Object.defineProperty(document, 'ariaNotify', { value: ariaNotify, configurable: true });
  const real = document.querySelectorAll.bind(document);
  jest
    .spyOn(document, 'querySelectorAll')
    .mockImplementation((selector: string) => real(selector.replace(/:modal/g, '[data-modal]')));
});

afterEach(() => {
  // Lets a waiting batch go, so that it can't collect the next test's messages.
  jest.runAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete (document as any).ariaNotify;
  document.body.innerHTML = '';
});

describe('joining announcements made close together', () => {
  test('a burst is sent as one message, in the order made', () => {
    announce('Saved.');
    announce('Closing.');
    announce('Done.');
    expect(sent()).toEqual([]);

    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Saved. Closing. Done.', { priority: 'normal' }]]);
    expect(region().textContent).toBe('');
  });

  test('the window runs from the first announcement and is not extended', () => {
    announce('One.');
    jest.advanceTimersByTime(WINDOW - 1);
    announce('Two.');
    expect(sent()).toEqual([]);

    jest.advanceTimersByTime(1);
    expect(sent()).toEqual([['One. Two.', { priority: 'normal' }]]);

    announce('Three.');
    jest.advanceTimersByTime(WINDOW - 1);
    expect(sent()).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(sent()[1]).toEqual(['Three.', { priority: 'normal' }]);
  });

  test('assertive announcements come first and make the whole batch assertive', () => {
    announce('Polite one.');
    announce('Urgent one.', 'assertive');
    announce('Polite two.');
    announce('Urgent two.', 'assertive');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([
      ['Urgent one. Urgent two. Polite one. Polite two.', { priority: 'high' }]
    ]);
  });

  test.each([
    // No sentence punctuation: a period is added.
    ['Loading', 'Loading. Next'],
    ['Results (3)', 'Results (3). Next'],
    ['Saved "Draft"', 'Saved "Draft". Next'],
    ['Page 1.5', 'Page 1.5. Next'],
    ['Loading ', 'Loading. Next'],
    // Already punctuated.
    ['Loading.', 'Loading. Next'],
    ['Loading...', 'Loading... Next'],
    ['Loading\u2026', 'Loading\u2026 Next'],
    ['Delete it?', 'Delete it? Next'],
    ['Saved!', 'Saved! Next'],
    ['Saved. ', 'Saved. Next'],
    // Punctuation, then a closing quote or bracket.
    ['They said "yes."', 'They said "yes." Next'],
    ['It\u2019s \u201cdone!\u201d', 'It\u2019s \u201cdone!\u201d Next'],
    ['(All done.)', '(All done.) Next'],
    ['\u00ab Fini ! \u00bb', '\u00ab Fini ! \u00bb Next'],
    // Other scripts.
    ['\u4fdd\u5b58\u3057\u307e\u3057\u305f\u3002', '\u4fdd\u5b58\u3057\u307e\u3057\u305f\u3002 Next'],
    ['\u300c\u5b8c\u4e86\u3002\u300d', '\u300c\u5b8c\u4e86\u3002\u300d Next'],
    ['\u5b8c\u6210\uff01', '\u5b8c\u6210\uff01 Next'],
    ['\u0647\u0644 \u062a\u0631\u064a\u062f\u061f', '\u0647\u0644 \u062a\u0631\u064a\u062f\u061f Next'],
    ['\u0938\u0939\u0947\u091c\u093e \u0917\u092f\u093e\u0964', '\u0938\u0939\u0947\u091c\u093e \u0917\u092f\u093e\u0964 Next']
  ])('%j is separated from the next announcement', (first, joined) => {
    announce(first);
    announce('Next');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([[joined, { priority: 'normal' }]]);
  });

  test('a lone announcement is not altered', () => {
    announce(' 3 results ');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([[' 3 results ', { priority: 'normal' }]]);
  });

  test('empty announcements are skipped, along with their politeness', () => {
    announce('Loading');
    announce('', 'assertive');
    announce('  ');
    announce('3 results');
    announce('');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Loading. 3 results', { priority: 'normal' }]]);
  });

  test('an empty announcement does not start the window', () => {
    announce('');
    jest.advanceTimersByTime(WINDOW - 1);
    announce('Loading');
    jest.advanceTimersByTime(1);
    announce('3 results');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Loading. 3 results', { priority: 'normal' }]]);
  });

  test('the last announcement in a batch is not altered', () => {
    announce('Loading');
    announce(' 3 results ');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Loading.  3 results ', { priority: 'normal' }]]);
  });

  test('a batch of empty announcements sends nothing', () => {
    announce('');
    announce(' ', 'assertive');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([]);
    expect(region().textContent).toBe('');
  });

  test('a message that is not a string does not throw', () => {
    announce(3 as any);
    announce(undefined as any);
    announce('results');

    expect(() => jest.advanceTimersByTime(WINDOW)).not.toThrow();
    expect(sent()).toEqual([['3. results', { priority: 'normal' }]]);
  });
});

describe('keys', () => {
  test('only the latest announcement for a key is heard, in its own place and politeness', () => {
    announce('12 results', 'assertive', { key: 'results' });
    announce('Filters applied');
    announce('3 results', 'polite', { key: 'results' });
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Filters applied. 3 results', { priority: 'normal' }]]);
  });

  test('a later assertive announcement for a key is spoken first', () => {
    announce('Saving', 'polite', { key: 'save' });
    announce('3 results');
    announce('Save failed', 'assertive', { key: 'save' });
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Save failed. 3 results', { priority: 'high' }]]);
  });

  test('announcements with different keys, or none, are all heard', () => {
    announce('One', 'polite', { key: 'a' });
    announce('Two', 'polite', { key: 'b' });
    announce('Three');
    announce('Four', 'polite', {});
    announce('Five', 'polite', { key: '' });
    announce('Six', 'polite', { key: '' });
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['One. Two. Three. Four. Five. Six', { priority: 'normal' }]]);
  });

  test('an empty announcement does not drop an earlier one with the same key', () => {
    announce('3 results', 'polite', { key: 'results' });
    announce('', 'polite', { key: 'results' });
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['3 results', { priority: 'normal' }]]);
  });

  test('a key has no effect across batches', () => {
    announce('12 results', 'polite', { key: 'results' });
    jest.advanceTimersByTime(WINDOW);
    announce('3 results', 'polite', { key: 'results' });
    jest.advanceTimersByTime(WINDOW);

    expect(sent().map(([message]: any) => message)).toEqual(['12 results', '3 results']);
  });

  test('a key has no effect when the live region is reachable', () => {
    closeModal();
    announce('Ready');
    jest.advanceTimersByTime(REGISTRATION_DELAY);

    announce('12 results', 'polite', { key: 'results' });
    expect(region().textContent).toBe('12 results');
    announce('3 results', 'polite', { key: 'results' });
    expect(region().textContent).toBe('3 results');
    expect(sent()).toEqual([]);
  });

  test.each([null, undefined])('options of %s are ignored', (options) => {
    expect(() => announce('Saved', 'polite', options as any)).not.toThrow();
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Saved', { priority: 'normal' }]]);
  });
});

describe('choosing how to deliver when the batch is sent', () => {
  /** Leaves a registered, empty live region on the page. */
  const registerRegion = (): void => {
    closeModal();
    announce('Earlier announcement');
    jest.advanceTimersByTime(REGISTRATION_DELAY + 500);
    openModal();
  };

  test('announcements join a waiting batch after the modal closes, and go to the live region', () => {
    registerRegion();
    announce('Saved');
    closeModal();
    announce('Dialog closed', 'assertive');
    expect(region().textContent).toBe('');

    jest.advanceTimersByTime(WINDOW);

    expect(region().textContent).toBe('Dialog closed. Saved');
    expect(region().getAttribute('aria-live')).toBe('assertive');
    expect(sent()).toEqual([]);

    jest.advanceTimersByTime(500);
    expect(region().textContent).toBe('');
  });

  test('a modal that closes and opens again mid-batch is still heard through ariaNotify()', () => {
    registerRegion();
    announce('Step 1 saved');
    closeModal();
    announce('Loading step 2');
    openModal();
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Step 1 saved. Loading step 2', { priority: 'normal' }]]);
    expect(region().textContent).toBe('');
  });

  test('a batch sent to an unregistered live region waits for the registration delay', () => {
    announce('Saved');
    closeModal();
    jest.advanceTimersByTime(WINDOW + REGISTRATION_DELAY - 1);
    expect(region().textContent).toBe('');

    jest.advanceTimersByTime(1);
    expect(region().textContent).toBe('Saved');
  });

  test('a batch that repeats the last live region message is marked as a repeat', () => {
    registerRegion();
    announce('Earlier announcement');
    closeModal();
    jest.advanceTimersByTime(WINDOW);

    expect(region().textContent).toBe('Earlier announcement\u00a0');
  });

  test('the live region is created again if it is removed mid-batch', () => {
    announce('Saved');
    document.body.innerHTML = '';
    jest.advanceTimersByTime(WINDOW + REGISTRATION_DELAY);

    expect(region().textContent).toBe('Saved');
    expect(sent()).toEqual([]);
  });

  test('announcements are neither joined nor delayed when the live region is reachable', () => {
    registerRegion();
    closeModal();

    announce('First');
    expect(region().textContent).toBe('First');
    announce('Second');
    expect(region().textContent).toBe('Second');

    jest.advanceTimersByTime(WINDOW);
    expect(sent()).toEqual([]);
  });

  test('a modal opening after a live region announcement does not pull it into the batch', () => {
    registerRegion();
    closeModal();
    announce('Opening');
    openModal();
    announce('Sign in');
    jest.advanceTimersByTime(WINDOW);

    expect(sent()).toEqual([['Sign in', { priority: 'normal' }]]);
  });
});
