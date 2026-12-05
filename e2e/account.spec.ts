import { devices, expect, test, type Page } from '@playwright/test';
import { FakeCloud } from './fakeCloud';

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;
const account = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadAccount.getState())`) as Promise<T>;

async function tap(page: Page, name: string | RegExp) {
  const button = page.getByRole('button', { name }).first();
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await button.tap(); else await button.click();
}
async function signIn(page: Page, email: string) {
  await tap(page, /Playing as guest/);
  await page.getByLabel('Email').fill(email);
  await tap(page, 'Email me a code');
  await page.getByLabel('Code from the email').fill('123456');
  await tap(page, 'Sign in');
  await expect(page.getByText('Signed in as')).toBeVisible();
  await expect(page.getByText('Your progress is saved online.')).toBeVisible();
}
/** Clears the chosen level by typing every word. */
async function clearLevel(page: Page) {
  await tap(page, /the story/);
  await tap(page, 'Start hunting');
  await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => !z.kind.blast)), { timeout: 15_000 }).toBe(true);
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 40000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast);
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible();
  await page.evaluate(() => (window as any).deadKeys.getState().toMenu());
}

test.setTimeout(150_000);
let errors: string[];
const watch = (page: Page) => {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(m.text()); });
};
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

test('start on a laptop as a guest, sign in, and carry on on a phone', async ({ browser }, info) => {
  test.skip(info.project.name !== 'laptop', 'opens its own laptop and phone');
  const cloud = new FakeCloud();
  const laptopContext = await browser.newContext({ viewport: { width: 1366, height: 700 } });
  await cloud.attach(laptopContext);
  const laptop = await laptopContext.newPage();
  watch(laptop);
  await laptop.goto('/');

  // A guest clears the Cabin, then signs in: the progress goes into the new account.
  await clearLevel(laptop);
  await signIn(laptop, 'rook@example.com');
  expect(cloud.saveOf('rook@example.com').progress.cabin.stars).toBeGreaterThan(0);
  await tap(laptop, '‹ Menu');
  await tap(laptop, 'Hard');
  await expect.poll(() => cloud.saveOf('rook@example.com')?.settings.mode).toBe('hard');

  const phoneContext = await browser.newContext({ ...devices['Pixel 7'] });
  await cloud.attach(phoneContext);
  const phone = await phoneContext.newPage();
  watch(phone);
  await phone.goto('/');
  await signIn(phone, 'rook@example.com');
  await expect(phone.getByRole('region', { name: 'Lifetime stats' }).getByText('Levels cleared').locator('..')).toContainText('1');
  await phone.screenshot({ path: info.outputPath('phone-account.png') });
  await tap(phone, '‹ Menu');
  await expect(phone.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  await tap(phone, 'Continue the story');
  await expect(phone.getByRole('button', { name: /^Level 2, Dead Road$/ })).toBeEnabled();
  await phone.screenshot({ path: info.outputPath('phone-map.png') });

  // A level cleared on the phone shows up on the laptop.
  await tap(phone, '‹ Menu');
  await phone.evaluate(() => (window as any).deadKeys.getState().selectLevel('dead-road'));
  await clearLevel(phone);
  await expect.poll(() => cloud.saveOf('rook@example.com')?.progress['dead-road']?.stars ?? 0).toBeGreaterThan(0);
  await laptop.reload();
  await expect.poll(() => account(laptop, s => s.sync)).toBe('synced');
  expect(await state(laptop, s => s.progress['dead-road']?.stars ?? 0)).toBeGreaterThan(0);
  expect(await state(laptop, s => s.levelId)).toBe('gas-station');
  await laptopContext.close();
  await phoneContext.close();
});

test('keeps playing offline, saves later, signs out and deletes the account', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'laptop', 'the same on every screen');
  const cloud = new FakeCloud();
  await cloud.attach(context);
  await page.goto('/');
  await signIn(page, 'kai@example.com');
  await tap(page, '‹ Menu');

  // The connection drops. The game carries on and keeps the progress on the device.
  cloud.down = true;
  await clearLevel(page);
  await expect.poll(() => account(page, s => s.sync), { timeout: 15_000 }).toBe('offline');   // reads are retried for a few seconds first
  await expect(page.getByRole('button', { name: /offline, kept on this device/ })).toBeVisible();
  expect(cloud.saveOf('kai@example.com').progress).toEqual({});

  // Signing out now would lose it, so the game asks first.
  await tap(page, /Signed in/);
  await tap(page, 'Sign out');
  await expect(page.getByRole('alertdialog', { name: 'Progress not saved online' })).toBeVisible();
  await tap(page, 'Stay signed in');

  // The connection comes back and the save catches up.
  cloud.down = false;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(() => cloud.saveOf('kai@example.com')?.progress.cabin?.stars ?? 0).toBeGreaterThan(0);

  // Signing out leaves the device as a new guest; signing in brings the progress back.
  await tap(page, 'Sign out');
  await expect(page.getByText(/playing as a guest/)).toBeVisible();
  expect(await state(page, s => Object.keys(s.progress).length)).toBe(0);
  await page.getByLabel('Email').fill('kai@example.com');
  await tap(page, 'Email me a code');
  await page.getByLabel('Code from the email').fill('000000');
  await tap(page, 'Sign in');
  await expect(page.getByRole('alert')).toHaveText(/wrong or has expired/);
  await page.getByLabel('Code from the email').fill('123456');
  await tap(page, 'Sign in');
  await expect(page.getByText('Your progress is saved online.')).toBeVisible();
  expect(await state(page, s => s.progress.cabin?.stars ?? 0)).toBeGreaterThan(0);

  // Deleting the account removes it and its save, after asking.
  await tap(page, 'Delete account');
  await page.screenshot({ path: info.outputPath('delete.png') });
  await tap(page, 'Delete for good');
  await expect(page.getByText(/playing as a guest/)).toBeVisible();
  expect(cloud.users.size).toBe(0);
  expect(cloud.saves.size).toBe(0);
  expect(await state(page, s => Object.keys(s.progress).length)).toBe(0);
  await page.reload();
  await expect(page.getByRole('button', { name: /Playing as guest/ })).toBeVisible();
});

test('the account screen fits, and guests never download the online save code', async ({ page, context }, info) => {
  const cloud = new FakeCloud();
  await cloud.attach(context);
  const fetched: string[] = [];
  page.on('request', r => fetched.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Endless hunt' })).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Playing as guest/ })).toBeInViewport();
  expect(fetched.filter(u => /cloud/.test(u))).toEqual([]);

  const fits = () => page.evaluate(() => { const o = document.querySelector('.overlay.account')!; return o.scrollWidth <= o.clientWidth; });
  await tap(page, /Playing as guest/);
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeInViewport();
  await expect(page.getByLabel('Email')).toBeInViewport();
  expect(await fits()).toBe(true);
  await page.screenshot({ path: info.outputPath('guest.png') });

  await page.getByLabel('Email').fill('a.very.long.address.for.testing@example.com');
  await tap(page, 'Email me a code');
  await expect(page.getByLabel('Code from the email')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeInViewport();
  expect(await fits()).toBe(true);
  await page.screenshot({ path: info.outputPath('code.png') });

  await page.getByLabel('Code from the email').fill('123456');
  await tap(page, 'Sign in');
  await expect(page.getByText('Your progress is saved online.')).toBeVisible();
  expect(await fits()).toBe(true);
  await page.getByRole('button', { name: 'Delete account' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('signed-in.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Signed in · saved online/ })).toBeVisible();
});
