import { expect, test, type Browser, type Page } from '@playwright/test';

async function newPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 } });
  return ctx.newPage();
}

test('create a room, join by link and by code, refresh, and leave', async ({ browser }) => {
  const [sam, alex, kim] = [await newPage(browser), await newPage(browser), await newPage(browser)];
  const errors: string[] = [];
  for (const p of [sam, alex, kim]) p.on('pageerror', (e) => errors.push(e.message));

  await sam.goto('/');
  await sam.getByLabel('Your nickname').fill('Sam');
  await sam.getByRole('button', { name: 'Create room' }).click();
  await sam.waitForURL(/\/r\/[A-Z0-9]{5}$/);
  const code = sam.url().split('/r/')[1]!;

  await alex.goto(`/r/${code}`);
  await alex.getByLabel('Your nickname').fill('Alex');
  await alex.getByRole('button', { name: 'Join' }).click();
  await expect(alex.getByText('Alex (you)')).toBeVisible();

  await kim.goto('/');
  await kim.getByLabel('Your nickname').fill('Kim');
  await kim.getByLabel('Room code').fill(code.toLowerCase());
  await kim.getByRole('button', { name: 'Join' }).click();

  const seats = sam.getByRole('list', { name: 'Seats' }).getByRole('listitem');
  await expect(seats).toContainText(['Sam (you)', 'Alex', 'Kim', 'Empty seat', 'Empty seat']);

  // A refresh returns to the same seat.
  await alex.reload();
  await expect(alex.getByRole('list', { name: 'Seats' }).getByRole('listitem').nth(1)).toContainText('Alex (you)');
  await expect(seats.nth(1)).not.toContainText('Away');

  // Nothing overflows sideways on a phone, even with the host's seat controls.
  expect(await sam.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // The host leaves; the next player takes over.
  sam.on('dialog', (d) => d.accept());
  await sam.getByRole('button', { name: 'Rules' }).click();
  await expect(sam.getByRole('dialog', { name: 'How to play' })).toContainText("Don't say what is or isn't in your hand");
  await sam.keyboard.press('Escape');
  await sam.getByRole('button', { name: 'Menu' }).click();
  await sam.getByRole('button', { name: 'Leave room' }).click();
  await expect(alex.getByText('You are now the host')).toBeVisible();
  await expect(alex.getByRole('button', { name: 'Kick Kim' })).toBeVisible();

  await alex.getByRole('button', { name: 'Kick Kim' }).click();
  await expect(kim.getByRole('heading', { name: 'You left the room' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('an unknown room says so', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Your nickname').fill('Sam');
  await page.getByLabel('Room code').fill('ZZZZZ');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'Room not found' })).toBeVisible();
});
