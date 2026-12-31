/**
 * @jest-environment node
 */

const pageGlobals = globalThis as any;

afterEach(() => {
  delete pageGlobals.document;
  delete pageGlobals.window;
  jest.resetModules();
});

test('the library can be imported where there is no page, as on a server', async () => {
  expect(typeof document).toBe('undefined');

  const library = await import('../src/index');

  expect(library.announce).toBeInstanceOf(Function);
});

test('importing the library does not read or change the page', async () => {
  // Records every property touched, so access behind a `typeof document` guard
  // is caught too.
  const touched: string[] = [];
  const watched = (name: string) =>
    new Proxy({}, {
      get: (_target, property) => void touched.push(`${name}.${String(property)}`),
      set: (_target, property) => {
        touched.push(`${name}.${String(property)}`);
        return true;
      }
    });
  pageGlobals.document = watched('document');
  pageGlobals.window = watched('window');

  await import('../src/index');

  expect(touched).toEqual([]);
});
