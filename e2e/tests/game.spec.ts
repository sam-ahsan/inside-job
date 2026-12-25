import { expect, test, type Browser, type Page } from '@playwright/test';

const PHONE = { width: 375, height: 740 };

async function join(browser: Browser, name: string, code?: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: PHONE, reducedMotion: 'reduce' })).newPage();
  await page.goto(code ? `/r/${code}` : '/');
  await page.getByLabel('Your nickname').fill(name);
  await page.getByRole('button', { name: code ? 'Join' : 'Create room' }).click();
  await expect(page.getByText(`${name} (you)`)).toBeVisible();
  return page;
}

const hand = (p: Page) => p.getByRole('group', { name: 'Your hand' }).getByRole('button');
const trick = (p: Page) => p.getByRole('list', { name: 'Trick' }).getByRole('listitem');
const over = (p: Page) => p.getByRole('heading', { name: /^The (Agents|Insider) wins?$/ });

/** Do whatever this player's screen is asking for. Returns whether there was anything to do. */
async function act(p: Page): Promise<boolean> {
  const click = (name: string | RegExp) => p.getByRole('button', { name }).click();
  const offers = p.getByRole('button', { name: /Trump/ });
  if (await offers.count()) {
    await offers.first().click();
    await expect(offers).toHaveCount(0);
    return true;
  }
  if (await p.getByText('Your turn.').isVisible()) {
    const before = await hand(p).count();
    // Aim at the corner a fanned card leaves showing.
    await hand(p).and(p.locator(':enabled')).first().click({ position: { x: 12, y: 14 } });
    await click(/^Play (blue|green|yellow|pink) \d+$/);
    await expect(hand(p)).toHaveCount(before - 1);
    return true;
  }
  const ready = p.getByRole('button', { name: 'Ready to vote' });
  if (await ready.isVisible()) {
    await ready.click();
    await expect(ready).toHaveCount(0);
    return true;
  }
  if (await p.getByText('Vote for the Insider').isVisible()) {
    await p.getByRole('radio').first().check();
    await click(/^Accuse/);
    await expect(p.getByText('Vote for the Insider')).toHaveCount(0);
    return true;
  }
  return false;
}

async function playOut(pages: Page[]) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (await over(pages[0]!).isVisible()) {
      for (const p of pages) await expect(over(p)).toBeVisible();
      return;
    }
    let acted = false;
    for (const p of pages) acted = (await act(p)) || acted;
    if (!acted) await pages[0]!.waitForTimeout(50);
  }
  throw new Error(`the game did not finish:\n${await pages[0]!.locator('body').ariaSnapshot()}`);
}

test('four browsers play a full game, with a refresh in the middle of a trick', async ({ browser }) => {
  const sam = await join(browser, 'Sam');
  const code = sam.url().split('/r/')[1]!;
  const pages = [sam, await join(browser, 'Alex', code), await join(browser, 'Kim', code), await join(browser, 'Lee', code)];
  const errors: string[] = [];
  for (const p of pages) p.on('pageerror', (e) => errors.push(e.message));
  await sam.getByRole('button', { name: 'Start game' }).click();

  // Each player holds to see their role: one Insider, and nothing on screen after letting go.
  const roles: string[] = [];
  for (const p of pages) {
    const hold = p.getByRole('button', { name: 'Press and hold to see it' });
    await expect(p.getByRole('button', { name: 'I know my role' })).toBeDisabled();
    await hold.hover();
    await p.mouse.down();
    roles.push((await p.getByTestId('role').innerText()).split('\n')[0]!);
    await p.mouse.up();
    await expect(p.getByTestId('role')).toHaveCount(0);
    await p.getByRole('button', { name: 'I know my role' }).click();
  }
  expect(roles.sort()).toEqual(['Agent', 'Agent', 'Agent', 'Insider']);

  // Play until two cards are on the table, then refresh everyone.
  for (let i = 0; (await trick(sam).count()) < 2; i++) {
    expect(i).toBeLessThan(50);
    for (const p of pages) if (await act(p)) break;
  }
  await expect.poll(() => trick(pages[3]!).count()).toBe(2);
  for (const p of pages) {
    const before = [await hand(p).allInnerTexts(), await trick(p).allInnerTexts()];
    await p.reload();
    await expect(trick(p)).toHaveCount(2);
    expect([await hand(p).allInnerTexts(), await trick(p).allInnerTexts()]).toEqual(before);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  }

  await playOut(pages);
  await expect(sam.getByRole('list', { name: 'Results' }).getByRole('listitem')).toHaveCount(4);
  await expect(pages[1]!.getByRole('button', { name: 'Rematch' })).toHaveCount(0);

  await sam.getByRole('button', { name: 'Rematch' }).click();
  for (const p of pages) await expect(p.getByRole('heading', { name: 'Your secret role' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the host lets a bot play for someone who left, and they can come back', async ({ browser }) => {
  const sam = await join(browser, 'Sam');
  const code = sam.url().split('/r/')[1]!;
  const alex = await join(browser, 'Alex', code);
  await join(browser, 'Kim', code);
  await sam.getByLabel('Turn timer').selectOption('30 sec');
  await expect(alex.getByLabel('Turn timer')).toHaveValue('30');
  await sam.getByRole('button', { name: 'Start game' }).click();
  await expect(alex.getByRole('heading', { name: 'Your secret role' })).toBeVisible();

  alex.on('dialog', (d) => d.accept());
  await alex.getByRole('button', { name: 'Menu' }).click();
  await alex.getByRole('button', { name: 'Leave room' }).click();
  const seat = sam.getByRole('list', { name: 'Players' }).getByRole('listitem').nth(1);
  await expect(seat).toContainText('Away');
  await sam.getByRole('button', { name: 'Let a bot play' }).click();
  await expect(seat).toContainText('Bot');

  await alex.goto(`/r/${code}`);
  await expect(alex.getByRole('heading', { name: 'Your secret role' })).toBeVisible();
  await expect(seat).not.toContainText('Bot');
  await expect(seat).not.toContainText('Away');

  // Someone who arrives during the game can only watch.
  const max = await (await browser.newContext()).newPage();
  await max.goto(`/r/${code}`);
  await max.getByLabel('Your nickname').fill('Max');
  await max.getByRole('button', { name: 'Join' }).click();
  await expect(max.getByText("You're watching.")).toBeVisible();
  await expect(hand(max)).toHaveCount(0);
});

test('one person and three bots play a full game', async ({ browser }) => {
  const sam = await join(browser, 'Sam');
  for (const name of ['Falcon', 'Badger', 'Magpie']) {
    await sam.getByRole('button', { name: 'Add a bot' }).click();
    await expect(sam.getByRole('button', { name: `Remove ${name}` })).toBeVisible();
  }
  await sam.getByRole('button', { name: 'Start game' }).click();
  await sam.getByRole('button', { name: 'Press and hold to see it' }).hover();
  await sam.mouse.down();
  await sam.mouse.up();
  await sam.getByRole('button', { name: 'I know my role' }).click();
  await playOut([sam]);
  await expect(sam.getByRole('button', { name: 'Rematch' })).toBeVisible();
});
