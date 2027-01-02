/**
 * @jest-environment node
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { JSDOM, VirtualConsole } from 'jsdom';

/**
 * Smoke-tests the announcement burst rig: that each case sends what it says it
 * sends, and that results reach the report. What is spoken is for a tester with
 * a screen reader to record.
 */
const HTML = readFileSync(join(__dirname, '../test-manual/announce-burst.html'), 'utf8');
const STORE = 'a11ykit-announce-burst-v1';

type Sent = { at: number; message: string; priority: string; focused: string };
const messages = (sent: Sent[]) => sent.map(({ at, message, priority }) => ({ at, message, priority }));

const openRig = (testId?: string, { notify = true, saved = {} as object } = {}) => {
  const sent: Sent[] = [];
  const errors: string[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e: Error) => errors.push(e.message));

  // A clock the test moves by hand, so no case has to be waited out.
  let now = 0;
  let nextId = 1;
  let timers: { id: number; due: number; run: () => void }[] = [];

  const dom = new JSDOM(HTML, {
    runScripts: 'dangerously',
    virtualConsole,
    url: 'http://localhost:8080/test-manual/announce-burst.html' + (testId ? `?t=${testId}` : ''),
    beforeParse(win: any) {
      win.localStorage.setItem(STORE, JSON.stringify(saved));
      win.setTimeout = (run: () => void, delay = 0) => {
        timers.push({ id: nextId, due: now + delay, run });
        return nextId++;
      };
      win.clearTimeout = (id: number) => {
        timers = timers.filter((t) => t.id !== id);
      };
      if (notify) {
        win.document.ariaNotify = (message: string, options: { priority: string }) =>
          sent.push({
            at: now,
            message,
            priority: options.priority,
            focused: win.document.activeElement.textContent
          });
      }
    }
  });
  const doc = dom.window.document;

  const advance = (ms: number): void => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => t.due <= end).sort((a, b) => a.due - b.due || a.id - b.id)[0];
      if (!next) break;
      timers = timers.filter((t) => t !== next);
      now = next.due;
      next.run();
    }
    now = end;
  };

  return {
    doc,
    sent,
    errors,
    advance,
    fire: () => doc.querySelector<HTMLButtonElement>('#active .steps button')!.click(),
    pick: (value: string) => doc.querySelector<HTMLInputElement>(`#active input[value="${value}"]`)!.click(),
    report: () => {
      doc.getElementById('btn-report')!.click();
      return doc.querySelector<HTMLTextAreaElement>('#report')!.value;
    },
    stored: () => JSON.parse(dom.window.localStorage.getItem(STORE)!)
  };
};

describe('announcement burst rig', () => {
  test('loads without script errors, with and without ariaNotify()', () => {
    expect(openRig().errors).toEqual([]);
    expect(openRig(undefined, { notify: false }).errors).toEqual([]);
  });

  test.each([
    [50, 'b-notifyJoin50-0'],
    [100, 'b-notifyJoin100-0'],
    [150, 'b-notifyCoalesce-0']
  ])('a burst is joined over a %ims window', (window, id) => {
    const rig = openRig(id);
    rig.fire();
    rig.advance(1000);

    expect(messages(rig.sent)).toEqual([
      {
        at: window,
        message: 'One: item added to cart. Two: cart total is forty dollars. Three: free shipping unlocked.',
        priority: 'normal'
      }
    ]);
  });

  test.each([
    ['b-notifyJoin50-50', ['One Two', 'Three']],
    ['b-notifyJoin100-50', ['One Two Three']],
    ['b-notifyCoalesce-50', ['One Two Three']]
  ])('%s sends a burst spread over 100ms', (id, expected) => {
    const rig = openRig(id);
    rig.fire();
    rig.advance(1000);

    expect(rig.sent.map((s) => s.message.match(/One|Two|Three/g)!.join(' '))).toEqual(expected);
  });

  test.each([
    ['d-join-plain', 'Item added Total forty dollars Free shipping unlocked'],
    ['d-join-periods', 'Item added. Total forty dollars. Free shipping unlocked']
  ])('%s sends one joined message', (id, message) => {
    const rig = openRig(id);
    rig.fire();
    rig.advance(5000);

    expect(rig.sent.map((s) => s.message)).toEqual([message]);
  });

  test.each(['q-notify', 'b-notify-0', 'd-join-plain'])(
    '%s can be fired once, without disabling the button',
    (id) => {
      // Disabling a focused button makes a screen reader say so, in the middle
      // of the messages being tested.
      const rig = openRig(id);
      const button = rig.doc.querySelector<HTMLButtonElement>('#active .steps button')!;
      rig.fire();
      rig.advance(5000);
      const sentOnce = rig.sent.length;
      expect(sentOnce).toBeGreaterThan(0);

      rig.fire();
      rig.advance(5000);
      expect(rig.sent).toHaveLength(sentOnce);
      expect(button.disabled).toBe(false);
      expect(button.hasAttribute('aria-disabled')).toBe(false);
    }
  );

  test('the repeat case sends the same message twice, far enough apart to finish', () => {
    const rig = openRig('d-repeat');
    rig.fire();
    rig.advance(10000);

    expect(messages(rig.sent)).toEqual([
      { at: 0, message: 'Item added to cart.', priority: 'normal' },
      { at: 4000, message: 'Item added to cart.', priority: 'normal' }
    ]);
  });

  test.each([
    ['d-long-clear', ''],
    ['d-long-keep', 'This is one long message.']
  ])('%s writes a long message to the live region', (id, after) => {
    const rig = openRig(id);
    const region = rig.doc.getElementById('announce-this')!;
    rig.fire();
    rig.advance(499);
    expect(region.textContent).toContain('This is one long message.');

    rig.advance(after ? 60000 : 1);
    if (after) expect(region.textContent).toContain(after);
    else expect(region.textContent).toBe('');
    expect(rig.sent).toEqual([]);
  });

  test.each([
    ['d-focus-same', 0],
    ['d-focus-later', 150]
  ])('%s moves focus and sends a message', (id, at) => {
    const rig = openRig(id);
    rig.fire();
    expect(rig.doc.activeElement!.textContent).toBe('Review order');
    rig.advance(1000);

    expect(rig.sent).toEqual([
      { at, message: 'Payment details saved.', priority: 'normal', focused: 'Review order' }
    ]);
  });

  test.each([
    ['p-normal-high', [[0, 'First', 'normal'], [1000, 'Second', 'high']]],
    ['p-high-normal', [[0, 'First', 'high'], [1000, 'Second', 'normal']]],
    ['p-jump', [[0, 'First', 'normal'], [1000, 'Second', 'normal'], [1200, 'Third', 'high']]]
  ])('%s sends messages with mixed priorities', (id, expected) => {
    const rig = openRig(id);
    rig.fire();
    rig.advance(5000);

    expect(rig.sent.map((s) => [s.at, s.message.split(' ')[0], s.priority])).toEqual(expected);
  });

  test.each([
    ['p-polite-assertive', 'polite', 'assertive'],
    ['p-assertive-polite', 'assertive', 'polite']
  ])('%s changes the live region between messages', (id, first, second) => {
    const rig = openRig(id);
    const region = rig.doc.getElementById('announce-this')!;
    const state = () => [region.getAttribute('aria-live'), region.textContent!.split(' ')[0]];

    rig.fire();
    expect(state()).toEqual([first, 'First']);
    rig.advance(1000);
    expect(state()).toEqual([second, 'Second']);
    expect(rig.sent).toEqual([]);
  });

  test('a mixed priority verdict is saved and reaches its table and the report', () => {
    const rig = openRig('p-high-normal');
    rig.pick('cut');

    expect(rig.stored()).toEqual({ 'p-high-normal': { verdict: 'cut' } });
    expect(rig.doc.querySelector('#t-part5 tr.current')!.textContent).toContain('interrupted');
    expect(rig.report()).toContain('| ariaNotify — high, then normal | interrupted |');
  });

  test('cases that need ariaNotify() are disabled where it is not supported', () => {
    const rig = openRig(undefined, { notify: false });
    const state = (id: string) =>
      rig.doc.querySelector<HTMLButtonElement>(`button[data-test="${id}"]`)!.disabled;

    for (const id of [
      'b-notifyJoin50-0', 'b-notifyJoin100-50', 'd-join-plain', 'd-join-periods',
      'd-repeat', 'd-focus-same', 'd-focus-later', 'p-normal-high', 'p-high-normal', 'p-jump'
    ]) {
      expect([id, state(id)]).toEqual([id, true]);
    }
    expect(state('d-long-clear')).toBe(false);
    expect(state('d-long-keep')).toBe(false);
    expect(state('p-polite-assertive')).toBe(false);
    expect(state('p-assertive-polite')).toBe(false);
  });

  test('a new verdict is saved and reaches the report', () => {
    const rig = openRig('d-repeat');
    rig.pick('once');

    expect(rig.stored()).toEqual({ 'd-repeat': { verdict: 'once' } });
    expect(rig.report()).toMatch(/\| .*same message twice.* \| second one silent \|/i);
  });

  test('every run button says which case it runs', () => {
    const names = [...openRig().doc.querySelectorAll('button[data-test]')].map((b) =>
      b.getAttribute('aria-label')
    );
    expect(names).toContain('run: ariaNotify — normal, coalesced (50ms), same task');
    expect(names).toContain('run: Repeats, The same message twice, 4 seconds apart');
    expect(new Set(names).size).toBe(names.length);
  });

  describe('readings in the report', () => {
    const reading = (saved: Record<string, string>): string => {
      const verdicts = Object.fromEntries(
        Object.entries(saved).map(([id, verdict]) => [`d-${id}`, { verdict }])
      );
      return openRig(undefined, { saved: verdicts }).report().split('### Part 4')[1].split('### Part 5')[0];
    };

    test.each([
      [{}, []],
      // Pauses
      [{ 'join-plain': 'run', 'join-periods': 'pauses' }, ['keep them']],
      [{ 'join-plain': 'pauses', 'join-periods': 'pauses' }, ['make no difference']],
      [{ 'join-plain': 'run', 'join-periods': 'run' }, ['did not separate']],
      [{ 'join-plain': 'pauses', 'join-periods': 'run' }, ['did not separate']],
      [{ 'join-plain': 'pauses', 'join-periods': 'spoken' }, ['read aloud']],
      [{ 'join-plain': 'pauses', 'join-periods': 'lost' }, ['not all heard']],
      [{ 'join-plain': 'pauses' }, []],
      // Repeats
      [{ repeat: 'both' }, ['4 seconds apart was spoken again']],
      [{ repeat: 'once' }, ['needs the same repeat handling']],
      [{ repeat: 'none' }, ['neither message was spoken']],
      // Clearing
      [{ 'long-clear': 'finished' }, ['did not cut']],
      [{ 'long-clear': 'cut', 'long-keep': 'finished' }, ['is what stopped']],
      [{ 'long-clear': 'none', 'long-keep': 'finished' }, ['is what stopped']],
      [{ 'long-clear': 'cut', 'long-keep': 'cut' }, ['something else']],
      [{ 'long-clear': 'cut' }, []],
      // Focus
      [{ 'focus-same': 'both', 'focus-later': 'both' }, ['survives a focus move']],
      [{ 'focus-same': 'focus', 'focus-later': 'both' }, ['only when sent 150ms later']],
      [{ 'focus-same': 'cut', 'focus-later': 'message' }, ['only when sent 150ms later']],
      [{ 'focus-same': 'both', 'focus-later': 'cut' }, ['at risk']],
      [{ 'focus-same': 'focus', 'focus-later': 'focus', repeat: 'both' }, ['spoken again', 'at risk']],
      // Nothing shows ariaNotify() speaks here at all, so focus can't be blamed.
      [{ 'focus-same': 'focus', 'focus-later': 'focus' }, ['Run the repeat case']],
      [{ 'focus-same': 'none', 'focus-later': 'none', repeat: 'none' }, ['neither message', 'Run the repeat case']]
    ])('%j', (saved, expected) => {
      const lines = reading(saved as Record<string, string>)
        .split('\n')
        .filter((line) => line.startsWith('**'));

      expect(lines).toHaveLength(expected.length);
      (expected as string[]).forEach((text, i) => expect(lines[i]).toContain(text));
    });

    test.each([
      [{}, []],
      [{ 'normal-high': 'cut' }, ['interrupted the normal one']],
      [{ 'normal-high': 'resumed' }, ['then carried on']],
      [{ 'normal-high': 'queued' }, ['waited for the normal one']],
      [{ 'high-normal': 'cut' }, ['does not protect']],
      [{ 'high-normal': 'queued' }, ['waited for the high-priority one']],
      [{ jump: 'jumped' }, ['spoken before']],
      [{ jump: 'order' }, ['waited behind']],
      // Nothing to say about priority when a message was lost.
      [{ 'normal-high': 'second', 'high-normal': 'none', jump: 'lost' }, []],
      [
        { 'normal-high': 'cut', 'polite-assertive': 'cut', 'high-normal': 'queued', 'assertive-polite': 'queued' },
        ['interrupted', 'waited', 'same result']
      ],
      [
        { 'normal-high': 'cut', 'polite-assertive': 'cut', 'high-normal': 'cut', 'assertive-polite': 'queued' },
        ['interrupted', 'does not protect', 'different results']
      ]
    ])('mixed priorities: %j', (saved, expected) => {
      const verdicts = Object.fromEntries(
        Object.entries(saved).map(([id, verdict]) => [`p-${id}`, { verdict }])
      );
      const lines = openRig(undefined, { saved: verdicts })
        .report()
        .split('### Part 5')[1]
        .split('\n')
        .filter((line) => line.startsWith('**'));

      expect(lines).toHaveLength(expected.length);
      (expected as string[]).forEach((text, i) => expect(lines[i]).toContain(text));
    });

    const heard = { heard: [true, true, true], order: 'in' };
    const split = { heard: [true, true, false], order: 'in' };
    const windows = (a: object, b: object, c: object) => ({
      'b-notifyJoin50-0': a, 'b-notifyJoin50-50': a,
      'b-notifyJoin100-0': b, 'b-notifyJoin100-50': b,
      'b-notifyCoalesce-0': c, 'b-notifyCoalesce-50': c
    });

    test.each([
      [windows(heard, heard, heard), '(50ms)'],
      [windows(split, heard, heard), '(100ms)'],
      [windows(split, split, heard), '(150ms)']
    ])('names the shortest window that worked', (saved, expected) => {
      const line = openRig(undefined, { saved }).report().match(/\*\*Shortest window.*/)![0];
      expect(line).toContain(expected);
    });

    test('does not name a shortest window until every window has been run', () => {
      const { 'b-notifyJoin50-50': _missing, ...saved } = windows(heard, heard, heard);
      expect(openRig(undefined, { saved }).report()).not.toContain('Shortest window');
    });
  });

  test('results saved before the new cases existed still load', () => {
    const rig = openRig(undefined, {
      saved: {
        'q-replace': { verdict: 'cut' },
        'b-notifyCoalesce-0': { heard: [true, true, true], order: 'in' },
        'b-notifyCoalesce-50': { heard: [true, true, true], order: 'in' },
        'm-native-document': { spoke: 'yes' }
      }
    });
    const report = rig.report();

    expect(rig.errors).toEqual([]);
    expect(report).toContain('| Replace (shipped) | interrupted |');
    expect(report).toContain('| ariaNotify — normal, coalesced (150ms) | same task | 3/3 | in order |');
    expect(report).toContain('| Native <dialog> | document | spoke |');
    expect(report).toContain('### Part 4');
    expect(report).toContain('not run');
  });
});
