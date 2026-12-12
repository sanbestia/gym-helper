// The repo is public, so personal data must never be tracked. .gitignore is the one list of
// personal paths; these tests check that it covers them and that git tracks none of them.
import { execFileSync } from 'node:child_process';
import { describe, expect, test } from 'vitest';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

describe('personal files', () => {
  test.each([
    'private/mockup-data/build_data.py',
    'docs/design/mockup/data.local.js',
    'docs/design/mockup/history.local.js',
    'tools/import/import.local.sql',
    'Rutina.xlsx',
    '.playwright-mcp/page.yml',
    '.dev.vars',
    '.env',
  ])('.gitignore covers %s', (path) => {
    expect(() => git('check-ignore', '--quiet', '--no-index', path)).not.toThrow();
  });

  test('git tracks no file that .gitignore covers', () => {
    expect(git('ls-files', '--cached', '--ignored', '--exclude-standard')).toBe('');
  });
});
