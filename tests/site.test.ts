import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import * as a11ykit from '../src/index';

const ROOT = join(__dirname, '..');
const HTML = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
const page = new DOMParser().parseFromString(HTML, 'text/html');

describe('home page', () => {
  test('only calls functions the library exports', () => {
    const imported = [...HTML.matchAll(/import \{([^}]+)\} from/g)]
      .flatMap(([, names]) => names.split(',').map((name) => name.trim()));
    const shown = [...page.querySelectorAll('.job pre')]
      .flatMap((pre) => [...pre.textContent!.matchAll(/(?<![.\w])(\w+)\(/g)].map((m) => m[1]));

    expect(shown.length).toBeGreaterThan(0);
    [...imported, ...shown].forEach((name) => expect(a11ykit).toHaveProperty(name));
  });

  // Another live region would speak over the demo and make it misleading.
  test('has no live region apart from the one the demo compares with', () => {
    const live = [...page.querySelectorAll('[aria-live], [role="status"], [role="alert"], output')];
    expect(live.map((el) => el.id)).toEqual(['plain-region']);
    expect(live[0].closest('dialog')).toBeNull();
  });

  test('links only to files and sections that exist', () => {
    const paths = [...page.querySelectorAll('[href]')].map((el) => el.getAttribute('href')!);
    paths.filter((p) => p.startsWith('#')).forEach((p) => {
      expect(page.getElementById(p.slice(1))).not.toBeNull();
    });
    paths.filter((p) => p.startsWith('./')).forEach((p) => {
      expect([p, existsSync(join(ROOT, 'site', p)) || existsSync(join(ROOT, p))]).toEqual([p, true]);
    });
  });
});
