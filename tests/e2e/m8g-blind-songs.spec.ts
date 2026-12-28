import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, displayName: 'Léo' | 'Você'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function findOpenRound5AlbumHref(page: Page): Promise<string> {
  await page.goto('/grupos');
  const groupLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
  await expect(groupLink).toBeVisible();
  const groupHref = await groupLink.getAttribute('href');
  expect(groupHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

  await page.goto(`${groupHref}/rodadas/5`);
  const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
  expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
  return albumHref!;
}

test.describe.serial('M8g blind rule for song ratings on open rounds', () => {
  test('song rated on an open-round album is completely hidden from non-rated group member (profile Top 5, raw HTML, home feed) and from anon visitor', async ({
    browser,
    page,
  }) => {
    const voceContext = await browser.newContext();
    const vocePage = await voceContext.newPage();
    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    let albumHref = '';
    let ratedTrackId = '';

    try {
      // Léo has NOT reviewed Acabou Chorare in open Round 5 of Domingo de Disco.
      await devLoginAs(page, 'Léo');
      albumHref = await findOpenRound5AlbumHref(page);

      // Ensure Léo's Top 5 songs mode is auto.
      await page.goto('/u/leo');
      const autoBtn = page
        .getByRole('group', { name: 'Modo do Top 5 músicas' })
        .getByRole('button', { name: 'Automático' });
      if ((await autoBtn.getAttribute('aria-pressed')) !== 'true') {
        await autoBtn.click();
        await expect(autoBtn).toHaveAttribute('aria-pressed', 'true');
      }

      // Léo rates a track on Acabou Chorare (10.0) WITHOUT reviewing the album.
      await page.goto(albumHref);
      await expect(page.getByRole('heading', { name: /Acabou Chorare/i })).toBeVisible();

      const tracksSection = page.getByTestId('album-tracks-rail-section');
      await expect(tracksSection).toBeVisible();
      const firstTrackRow = tracksSection.locator('ol li[data-track-id]').first();
      await expect(firstTrackRow).toBeVisible();
      ratedTrackId = (await firstTrackRow.getAttribute('data-track-id')) ?? '';
      expect(ratedTrackId).toBeTruthy();

      const trackTitle =
        (await firstTrackRow.locator('span.break-words').first().textContent())?.trim() ?? '';
      expect(trackTitle.length).toBeGreaterThan(0);

      await firstTrackRow.getByTestId(`track-rate-trigger-${ratedTrackId}`).click();
      // The trigger text updates optimistically; wait for the save before navigating away.
      const ratingSaved = page.waitForResponse(
        (response) => response.request().method() === 'POST' && response.url().includes('/album/'),
      );
      await firstTrackRow
        .getByTestId(`track-picker-${ratedTrackId}`)
        .getByRole('button', { name: /^Nota 10 para /i })
        .click();
      await ratingSaved;
      await expect(firstTrackRow.getByTestId(`track-rate-trigger-${ratedTrackId}`)).toHaveText(
        '10',
      );

      // Confirm Léo sees his own rated song on his own profile Top 5.
      await page.goto('/u/leo');
      await expect(
        page
          .getByRole('list', { name: 'Top 5 músicas' })
          .locator(`li[data-track-id="${ratedTrackId}"]`),
      ).toBeVisible();

      // Você (fellow Domingo de Disco member who has NOT rated Acabou Chorare, and follows Léo)
      // must see ZERO trace of that song on Léo's profile or raw HTML.
      await devLoginAs(vocePage, 'Você');
      await vocePage.goto('/u/leo');
      await expect(vocePage.getByRole('heading', { name: 'Léo', exact: true })).toBeVisible();
      await expect(vocePage.locator(`li[data-track-id="${ratedTrackId}"]`)).toHaveCount(0);
      const voceProfileHtml = await vocePage.content();
      expect(voceProfileHtml).not.toContain(trackTitle);
      expect(voceProfileHtml).not.toContain(ratedTrackId);

      // Home feed across all tabs (Tudo, Grupos, Seguindo) must show ZERO trace of Léo's song.
      for (const feedUrl of ['/', '/?aba=grupos', '/?aba=seguindo']) {
        await vocePage.goto(feedUrl);
        const feedHtml = await vocePage.content();
        expect(feedHtml, `feed ${feedUrl} leaked open-round track title`).not.toContain(trackTitle);
        await expect(
          vocePage.locator('[data-testid="feed-tracks-item"]', { hasText: /Léo.*Acabou Chorare/i }),
        ).toHaveCount(0);
        await expect(
          vocePage
            .getByTestId('feed-group-item')
            .filter({ hasText: /Acabou Chorare/i })
            .filter({ hasText: /Léo/ }),
        ).toHaveCount(0);
      }

      // Logged-out visitor on /u/leo must also see ZERO trace of that song in raw HTML.
      await visitorPage.goto('/u/leo');
      await expect(visitorPage.getByRole('heading', { name: 'Léo', exact: true })).toBeVisible();
      const visitorProfileHtml = await visitorPage.content();
      expect(visitorProfileHtml).not.toContain(trackTitle);
      expect(visitorProfileHtml).not.toContain(ratedTrackId);
    } finally {
      // Restore Léo's clean state by removing the track rating on Acabou Chorare.
      try {
        if (albumHref && ratedTrackId) {
          await page.goto(albumHref);
          const tracksSection = page.getByTestId('album-tracks-rail-section');
          await expect(tracksSection).toBeVisible({ timeout: 5000 });
          const row = tracksSection.locator(`li[data-track-id="${ratedTrackId}"]`);
          const trigger = row.getByTestId(`track-rate-trigger-${ratedTrackId}`);
          if (
            (await trigger.isVisible({ timeout: 2000 })) &&
            (await trigger.textContent())?.trim() !== '—'
          ) {
            await trigger.click();
            await row.getByRole('button', { name: /Remover nota de/i }).click();
            await expect(trigger).toHaveText('—', { timeout: 5000 });
          }
        }
      } catch {
        // Best-effort cleanup
      }

      await voceContext.close();
      await visitorContext.close();
    }
  });
});
