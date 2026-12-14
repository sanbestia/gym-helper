import { execFileSync } from 'node:child_process';
import { expect, openWith, readTable, test } from './helpers.js';
import { plan } from './plan.js';

// A restore, played on the database of `wrangler dev`. A new epoch is seen by every user, so
// this file runs in its own project, after the others (playwright.config.js).
const onServer = (sql) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'gym-helper', '--local', '--command', sql], { stdio: 'pipe' });

const serverSessions = async (page) => {
  const response = await page.request.get('/api/changes?since=0');
  return (await response.json()).changes.sessions.map((s) => s.id);
};

async function syncNow(page) {
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Sincronizar ahora' }).click();
  await expect(page.locator('#sync')).toHaveText(/^Sincronizado \d\d:\d\d$/);
}

const restores = [
  ['another copy of the database (a new epoch)', () => "UPDATE server_meta SET value = lower(hex(randomblob(8))) WHERE key = 'epoch'"],
  ['the same copy put back in time (a lower rev)', (user) => `UPDATE user_revs SET rev = rev - 1 WHERE user_id = '${user}'`],
];

for (const [restore, change] of restores) {
  test(`after a restore to ${restore}, the device sends back what the server lost`, async ({ page, user }) => {
    await openWith(page, plan, { outbox: true });
    await syncNow(page);
    const before = new Set((await readTable(page, 'sessions')).map((s) => s.id));
    await page.getByRole('link', { name: 'Nueva sesión' }).click();
    await page.getByRole('button', { name: /^Serie 1:/ }).click();
    await page.getByRole('button', { name: 'Terminar sesión' }).click();
    await expect(page.getByText('Sesión guardada.')).toBeVisible();
    await syncNow(page);
    const [logged] = (await readTable(page, 'sessions')).map((s) => s.id).filter((id) => !before.has(id));
    await expect.poll(() => serverSessions(page)).toContain(logged);

    // The restored copy was made before that session was sent.
    onServer(`DELETE FROM sessions WHERE user_id = '${user}' AND id = '${logged}'; ${change(user)}`);
    expect(await serverSessions(page)).not.toContain(logged);

    // The bar already says "synced", so wait for the server itself.
    await syncNow(page);
    await expect.poll(() => serverSessions(page)).toContain(logged);
    expect((await readTable(page, 'sessions')).map((s) => s.id).sort()).toEqual([...before, logged].sort());
  });
}
