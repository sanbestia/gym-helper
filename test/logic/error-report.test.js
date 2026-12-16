import { expect, test } from 'vitest';
import { addToQueue, errorEntry, MAX_QUEUED } from '../../public/js/error-report.js';

const at = (minute) => new Date(Date.UTC(2026, 11, 12, 14, minute));

test('a report keeps the message, the stack and where it was caught, cut to their limits', () => {
  const error = new TypeError('x'.repeat(400));
  const entry = errorEntry(error, 'window', at(0), '#nueva');
  expect(entry).toMatchObject({ where: 'window', at: '2026-12-12T14:00:00.000Z', page: '#nueva', count: 1 });
  expect(entry.message).toHaveLength(300);
  expect(entry.stack).toContain('TypeError');
  expect(errorEntry('a plain text', 'promise', at(0), '').message).toBe('a plain text');
});

test('the same error again counts up; the queue keeps only the newest reports', () => {
  const boom = (minute) => errorEntry(new Error('boom'), 'window', at(minute), '');
  const queue = addToQueue(addToQueue([], boom(0)), boom(1));
  expect(queue).toHaveLength(1);
  expect(queue[0]).toMatchObject({ count: 2, at: '2026-12-12T14:01:00.000Z' });

  let full = [];
  for (let i = 0; i < MAX_QUEUED + 5; i++) full = addToQueue(full, errorEntry(new Error(`e${i}`), 'window', at(i), ''));
  expect(full).toHaveLength(MAX_QUEUED);
  expect(full.at(-1).message).toBe(`e${MAX_QUEUED + 4}`);
});
