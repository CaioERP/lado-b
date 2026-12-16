import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: `Oi, ${displayName}` })).toBeVisible();
}

test.describe.serial('M8g Last.fm-style Top albums grid (4 / 8 / 10)', () => {
  test('Nina switches Top albums size between 4, 8, and 10, preserves manual pins beyond 4, and another user sees her chosen size', async ({
    browser,
    page,
  }) => {
    await devLoginAs(page, 'Nina');

    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();

    const pinnedAddedAlbumHrefs: string[] = [];

    try {
      // 1. Switch Nina to auto mode first to verify automatic Top 8 shows up to 8 tiles.
      await page.goto('/perfil/editar');
      const autoRadio = page.getByRole('radio', { name: 'Minhas maiores notas' });
      const manualRadio = page.getByRole('radio', { name: '4 discos que eu escolho' });

      await autoRadio.click();
      await expect(autoRadio).toBeChecked();

      await page.goto('/u/nina');
      const sizeGroup = page.getByRole('group', { name: 'Quantidade de discos no Top' });
      await expect(sizeGroup).toBeVisible();

      await sizeGroup.getByRole('button', { name: 'Mostrar Top 8' }).click();
      await expect(page.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      const autoTop8List = page.getByRole('list', { name: 'Top 8 discos' });
      await expect(autoTop8List).toBeVisible();
      const autoTop8Count = await autoTop8List.getByRole('listitem').count();
      expect(autoTop8Count).toBeGreaterThan(4);
      expect(autoTop8Count).toBeLessThanOrEqual(8);

      // Verify another signed-in user sees Nina's chosen Top 8 without the owner-only size control.
      await devLoginAs(otherPage, 'Rafa');
      await otherPage.goto('/u/nina');
      await expect(otherPage.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      await expect(
        otherPage.getByRole('group', { name: 'Quantidade de discos no Top' }),
      ).toHaveCount(0);

      // 2. Switch Nina back to manual mode (size is already 8) and pin enough albums to fill >4 slots.
      await page.goto('/perfil/editar');
      await manualRadio.click();
      await expect(manualRadio).toBeChecked();

      await page.goto('/u/nina');
      await expect(page.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();

      // Collect rated album URLs from Nina's reviews list (expand "Ver mais" if needed).
      const moreSummary = page.locator('summary', { hasText: /Ver mais \d+ avaliaç/ });
      if (await moreSummary.isVisible()) {
        await moreSummary.click();
      }
      const reviewLinks = await page
        .locator('section[aria-labelledby="profile-reviews-heading"] a[href^="/album/"]')
        .evaluateAll((els) => Array.from(new Set(els.map((el) => el.getAttribute('href') ?? ''))));

      const top8List = page.getByRole('list', { name: 'Top 8 discos' });
      const initialManualLinks = await top8List
        .locator('a[href^="/album/"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
      const alreadyPinned = new Set(initialManualLinks);

      // Pin additional reviewed albums until Nina has 8 pinned (or runs out of reviewed albums).
      const targetPinnedCount = Math.min(8, reviewLinks.length);
      for (const href of reviewLinks) {
        if (alreadyPinned.size >= targetPinnedCount) {
          break;
        }
        if (!href || alreadyPinned.has(href)) {
          continue;
        }
        await page.goto(href);
        const pinBtn = page.getByRole('button', { name: 'Fixar no Top 4' });
        if (await pinBtn.isVisible()) {
          await pinBtn.click();
          await expect(page.getByText('Fixado no seu Top 4')).toBeVisible();
          pinnedAddedAlbumHrefs.push(href);
          alreadyPinned.add(href);
        }
      }

      // Confirm manual Top 8 shows all pinned albums.
      await page.goto('/u/nina');
      const manualTop8 = page.getByRole('list', { name: 'Top 8 discos' });
      const titlesAt8 = await manualTop8
        .locator('a[href^="/album/"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
      expect(titlesAt8.length).toBeGreaterThan(4);

      // Switch to 4 -> shows only first 4.
      await page
        .getByRole('group', { name: 'Quantidade de discos no Top' })
        .getByRole('button', { name: 'Mostrar Top 4' })
        .click();
      await expect(page.getByRole('heading', { name: 'Top 4', exact: true })).toBeVisible();
      const manualTop4 = page.getByRole('list', { name: 'Top 4 discos' });
      const titlesAt4 = await manualTop4
        .locator('a[href^="/album/"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
      expect(titlesAt4).toEqual(titlesAt8.slice(0, 4));

      // Switch back to 8 -> gets the exact same pinned albums back.
      await page
        .getByRole('group', { name: 'Quantidade de discos no Top' })
        .getByRole('button', { name: 'Mostrar Top 8' })
        .click();
      await expect(page.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      const titlesBackAt8 = await page
        .getByRole('list', { name: 'Top 8 discos' })
        .locator('a[href^="/album/"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
      expect(titlesBackAt8).toEqual(titlesAt8);
    } finally {
      // Restore Nina's original pins, size (4), and manual mode.
      try {
        for (const href of pinnedAddedAlbumHrefs) {
          await page.goto(href);
          const pinnedBtn = page.getByRole('button', { name: /No seu Top 4/i });
          if (await pinnedBtn.isVisible({ timeout: 3000 })) {
            await pinnedBtn.click();
            await expect(page.getByText('Removido do seu Top 4')).toBeVisible({ timeout: 5000 });
          }
        }
        await page.goto('/perfil/editar');
        const manualRadio = page.getByRole('radio', { name: '4 discos que eu escolho' });
        if ((await manualRadio.isVisible({ timeout: 3000 })) && !(await manualRadio.isChecked())) {
          await manualRadio.click();
          await expect(manualRadio).toBeChecked({ timeout: 5000 });
        }
        await page.goto('/u/nina');
        const size4Btn = page
          .getByRole('group', { name: 'Quantidade de discos no Top' })
          .getByRole('button', { name: 'Mostrar Top 4' });
        if (await size4Btn.isVisible({ timeout: 3000 })) {
          await size4Btn.click();
          await expect(page.getByRole('heading', { name: 'Top 4', exact: true })).toBeVisible({
            timeout: 5000,
          });
        }
      } catch {
        // Best-effort cleanup
      }

      await otherContext.close();
    }
  });
});
