/**
 * @jest-environment node
 */

// There is no document or window here, as when rendering on a server, so any
// use of the page while the library loads throws.
test('importing the library does not read or change the page', async () => {
  expect(typeof document).toBe('undefined');

  const library = await import('../src/index');

  expect(library.announce).toBeInstanceOf(Function);
});
