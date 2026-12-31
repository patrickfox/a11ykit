/**
 * The app-wide choice of how announcements are delivered.
 *
 * The setting lasts for the life of the page, so each test loads its own copy
 * of the library. ariaNotify() and `:modal` are stand-ins, as in
 * announce-modal.test.ts.
 */
type Library = typeof import('../src/index');

const WINDOW = 150;
const REGISTRATION_DELAY = 100;

let announce: Library['announce'];
let configureAnnounce: Library['configureAnnounce'];
let dialog: HTMLElement;

const region = (): HTMLElement => document.getElementById('announce-this')!;
const closeModal = (): void => dialog.removeAttribute('data-modal');
const openModal = (): void => dialog.setAttribute('data-modal', '');

const supportAriaNotify = (): jest.Mock => {
  const ariaNotify = jest.fn();
  Object.defineProperty(document, 'ariaNotify', { value: ariaNotify, configurable: true });
  return ariaNotify;
};

/** Leaves a registered, empty live region on the page. */
const registerRegion = (): void => {
  announce('Earlier announcement');
  jest.advanceTimersByTime(REGISTRATION_DELAY + 500);
};

beforeEach(async () => {
  jest.useFakeTimers();
  document.body.innerHTML = '<dialog open></dialog>';
  dialog = document.querySelector('dialog')!;
  const real = document.querySelectorAll.bind(document);
  jest
    .spyOn(document, 'querySelectorAll')
    .mockImplementation((selector: string) => real(selector.replace(/:modal/g, '[data-modal]')));

  jest.resetModules();
  ({ announce, configureAnnounce } = await import('../src/index'));
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete (document as any).ariaNotify;
  document.body.innerHTML = '';
});

describe("transport: 'ariaNotify'", () => {
  test.each([
    ['open', openModal],
    ['not open', closeModal]
  ])('announcements are joined and sent through ariaNotify() with a modal %s', (_state, setUp) => {
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'ariaNotify' });
    setUp();

    announce('Loading');
    announce('Error', 'assertive');
    expect(ariaNotify).not.toHaveBeenCalled();
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify.mock.calls).toEqual([['Error. Loading', { priority: 'high' }]]);
    jest.advanceTimersByTime(REGISTRATION_DELAY);
    expect(region().textContent).toBe('');
  });

  test('keys work with no modal open', () => {
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'ariaNotify' });

    announce('12 results', 'polite', { key: 'results' });
    announce('3 results', 'polite', { key: 'results' });
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify.mock.calls).toEqual([['3 results', { priority: 'normal' }]]);
  });

  test.each([
    ['open', openModal],
    ['not open', closeModal]
  ])('without ariaNotify(), announcements are joined and sent through the live region with a modal %s', (_state, setUp) => {
    registerRegion();
    configureAnnounce({ transport: 'ariaNotify' });
    setUp();

    announce('Loading');
    announce('3 results');
    expect(region().textContent).toBe('');
    jest.advanceTimersByTime(WINDOW);

    expect(region().textContent).toBe('Loading. 3 results');
  });

  test('without ariaNotify(), a batch is not lost while the live region registers', () => {
    configureAnnounce({ transport: 'ariaNotify' });

    announce('Step 1');
    jest.advanceTimersByTime(WINDOW + REGISTRATION_DELAY / 2);
    // The first batch has been sent, but the region isn't ready for it yet.
    announce('Step 2');
    jest.advanceTimersByTime(REGISTRATION_DELAY / 2);
    expect(region().textContent).toBe('Step 1');

    // The region is ready now, so the second is written as soon as it is sent.
    jest.advanceTimersByTime(WINDOW - REGISTRATION_DELAY / 2);
    expect(region().textContent).toBe('Step 2');
  });

  test('works where the modal check throws', () => {
    // Real jsdom behavior: it rejects the :modal selector.
    (document.querySelectorAll as jest.Mock).mockRestore();
    expect(() => document.querySelectorAll('dialog:modal')).toThrow();
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'ariaNotify' });

    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify.mock.calls).toEqual([['Saved', { priority: 'normal' }]]);
  });
});

describe("transport: 'live-region'", () => {
  test.each([
    ['open', openModal],
    ['not open', closeModal]
  ])('announcements go straight to the live region, unjoined, with a modal %s', (_state, setUp) => {
    const ariaNotify = supportAriaNotify();
    registerRegion();
    configureAnnounce({ transport: 'live-region' });
    setUp();

    announce('First');
    expect(region().textContent).toBe('First');
    announce('Second');
    expect(region().textContent).toBe('Second');

    jest.advanceTimersByTime(WINDOW);
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test.each([
    ['open', openModal],
    ['not open', closeModal]
  ])('announcements are not joined without ariaNotify() support, with a modal %s', (_state, setUp) => {
    registerRegion();
    configureAnnounce({ transport: 'live-region' });
    setUp();

    announce('First');
    expect(region().textContent).toBe('First');
    announce('Second');
    expect(region().textContent).toBe('Second');
  });

  test('the first announcement still waits for the live region to register', () => {
    supportAriaNotify();
    configureAnnounce({ transport: 'live-region' });

    announce('Saved');
    jest.advanceTimersByTime(REGISTRATION_DELAY - 1);
    expect(region().textContent).toBe('');

    jest.advanceTimersByTime(1);
    expect(region().textContent).toBe('Saved');
  });

  test('inert content does not switch it to ariaNotify()', () => {
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'live-region' });
    document.body.innerHTML = '<main inert><div id="announce-this"></div></main>';

    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(region().textContent).toBe('Saved');
    expect(ariaNotify).not.toHaveBeenCalled();
  });
});

describe('changing the setting', () => {
  test('applies from the next announcement', () => {
    const ariaNotify = supportAriaNotify();
    registerRegion();

    announce('Before');
    expect(region().textContent).toBe('Before');

    configureAnnounce({ transport: 'ariaNotify' });
    announce('With ariaNotify');
    jest.advanceTimersByTime(WINDOW);
    expect(ariaNotify).toHaveBeenCalledTimes(1);

    configureAnnounce({ transport: 'live-region' });
    announce('With the live region');
    expect(region().textContent).toBe('With the live region');
    jest.advanceTimersByTime(WINDOW);
    expect(ariaNotify).toHaveBeenCalledTimes(1);
  });

  test('a waiting batch is sent using the setting at that moment', () => {
    const ariaNotify = supportAriaNotify();
    registerRegion();
    configureAnnounce({ transport: 'ariaNotify' });
    announce('Loading');

    configureAnnounce({ transport: 'live-region' });
    announce('3 results');
    jest.advanceTimersByTime(WINDOW);

    expect(region().textContent).toBe('Loading. 3 results');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test.each([
    [{ transport: 'arianotify' }],
    [{ transport: '' }],
    [{ transport: undefined }],
    [{}],
    [null],
    [undefined]
  ])('%j is ignored', (config) => {
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'ariaNotify' });

    expect(() => configureAnnounce(config as any)).not.toThrow();
    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
  });

  test('an unrecognized value leaves an app with no setting as it was', () => {
    const ariaNotify = supportAriaNotify();
    configureAnnounce({ transport: 'auto' as any });
    registerRegion();

    announce('No modal');
    expect(region().textContent).toBe('No modal');

    openModal();
    announce('Modal');
    jest.advanceTimersByTime(WINDOW);
    expect(ariaNotify.mock.calls).toEqual([['Modal', { priority: 'normal' }]]);
  });

  test('configuring does not read or change the page', () => {
    const before = document.documentElement.outerHTML;
    configureAnnounce({ transport: 'ariaNotify' });
    jest.runAllTimers();

    expect(document.documentElement.outerHTML).toBe(before);
  });
});
