import { announce } from '../src/announce';

/**
 * announce() while the live region is blocked by a native modal or `inert`.
 *
 * jsdom has no ariaNotify(), cannot open modals, and throws on `:modal`. These
 * tests supply a stand-in for ariaNotify() and answer `:modal` from an
 * attribute. Whether a real browser detects the modal, and whether anything is
 * spoken, is what the manual harness in test-manual/ is for.
 */
const REGISTRATION_DELAY = 100;
/** Announcements sent to ariaNotify() wait this long, so a burst can be joined. */
const WINDOW = 150;

const region = (): HTMLElement => document.getElementById('announce-this')!;

const supportAriaNotify = (): jest.Mock => {
  const ariaNotify = jest.fn();
  Object.defineProperty(document, 'ariaNotify', { value: ariaNotify, configurable: true });
  return ariaNotify;
};

const supportModalSelector = (): void => {
  const real = document.querySelectorAll.bind(document);
  jest
    .spyOn(document, 'querySelectorAll')
    .mockImplementation((selector: string) => real(selector.replace(/:modal/g, '[data-modal]')));
};

const openModal = (): HTMLElement => {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  dialog.setAttribute('data-modal', '');
  document.body.appendChild(dialog);
  return dialog;
};

/** Leaves a registered, empty live region on the page. */
const registerRegion = (): void => {
  announce('Earlier announcement');
  jest.advanceTimersByTime(REGISTRATION_DELAY + 500);
};

describe('announce() when the live region may be blocked', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    // Lets a waiting batch go, so that it can't collect the next test's messages.
    jest.runAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete (document as any).ariaNotify;
    document.body.innerHTML = '';
  });

  test('goes to ariaNotify() and leaves the live region empty while a native modal is open', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    registerRegion();
    openModal();

    announce('Email address is required');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
    expect(ariaNotify.mock.calls[0][0]).toBe('Email address is required');
    expect(ariaNotify.mock.contexts[0]).toBe(document);
    expect(region().textContent).toBe('');
  });

  test.each([
    ['polite', 'normal'],
    ['assertive', 'high'],
    [undefined, 'normal'],
    ['urgent', 'normal']
  ])('sends %s announcements at %s priority', (manners, priority) => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    openModal();

    announce('Password is too short', manners);
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledWith('Password is too short', { priority });
  });

  test('uses a live region placed inside the open modal', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    openModal().innerHTML = '<div id="announce-this" aria-live="polite"></div>';

    announce('Email address is required');
    jest.advanceTimersByTime(REGISTRATION_DELAY);

    expect(region().textContent).toBe('Email address is required');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test('uses a live region inside an open modal that is itself inside inert content', () => {
    // A modal escapes the inertness of its ancestors, so the region is reachable.
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    document.body.innerHTML =
      '<main inert><dialog open data-modal><div id="announce-this"></div></dialog></main>';

    announce('Postcode is not recognised');
    jest.advanceTimersByTime(REGISTRATION_DELAY);

    expect(region().textContent).toBe('Postcode is not recognised');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test.each([
    ['the modal itself', '<dialog open data-modal inert><div id="announce-this"></div></dialog>'],
    [
      'content inside the modal',
      '<dialog open data-modal><div inert><div id="announce-this"></div></div></dialog>'
    ]
  ])('goes to ariaNotify() when inert is on %s', (_where, html) => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    document.body.innerHTML = html;

    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
  });

  test('uses the live region while a non-modal dialog is open', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    registerRegion();
    openModal().removeAttribute('data-modal');

    announce('Saved');

    expect(region().textContent).toBe('Saved');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test('goes to ariaNotify() for inert content even when the modal check throws', () => {
    const ariaNotify = supportAriaNotify();
    document.body.innerHTML = '<main inert><div id="announce-this"></div></main>';

    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
  });

  test('uses the live region when the modal check throws', () => {
    const ariaNotify = supportAriaNotify();
    // No stand-in: this is jsdom rejecting the selector for real.
    expect(() => document.querySelectorAll('dialog:modal')).toThrow();

    expect(() => announce('Saved')).not.toThrow();
    jest.advanceTimersByTime(REGISTRATION_DELAY);

    expect(region().textContent).toBe('Saved');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test('goes to ariaNotify() when the live region is inside inert content', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    document.body.innerHTML =
      '<main inert><div><div id="announce-this" aria-live="polite"></div></div></main>';

    announce('Saved');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
    expect(region().textContent).toBe('');
  });

  test('returns the live region, creating it if needed, and leaves it empty', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    openModal();

    const returned = announce('First announcement of the visit');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify).toHaveBeenCalledTimes(1);
    expect(returned).toBe(region());
    expect(returned.parentElement).toBe(document.body);
    expect(returned.textContent).toBe('');
  });

  test('a live region created during a modal still gets its registration delay', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    const dialog = openModal();
    announce('During the modal');
    jest.advanceTimersByTime(1000);
    dialog.remove();

    announce('After the modal');

    expect(region().textContent).toBe('');
    jest.advanceTimersByTime(REGISTRATION_DELAY - 1);
    expect(region().textContent).toBe('');
    jest.advanceTimersByTime(1);
    expect(region().textContent).toBe('After the modal');
    expect(ariaNotify).toHaveBeenCalledTimes(1);
  });

  test('drops an announcement still waiting for the live region to register', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    announce('Before the modal');
    openModal();

    announce('During the modal');
    jest.advanceTimersByTime(WINDOW);

    expect(ariaNotify.mock.calls.map(([message]) => message)).toEqual(['During the modal']);
    expect(region().textContent).toBe('');
  });

  test('uses the live region when nothing blocks it', () => {
    const ariaNotify = supportAriaNotify();
    supportModalSelector();
    registerRegion();

    announce('Saved', 'assertive');

    expect(region().textContent).toBe('Saved');
    expect(region().getAttribute('aria-live')).toBe('assertive');
    expect(ariaNotify).not.toHaveBeenCalled();
  });

  test('uses the live region during a modal when ariaNotify() is not supported', () => {
    supportModalSelector();
    registerRegion();
    openModal();

    announce('Saved');

    expect(region().textContent).toBe('Saved');
  });
});
