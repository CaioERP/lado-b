import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M2 catalog, reviews, profile stats, Top 4, and queue flows', () => {
  test('Rafa profile displays seeded stats, score distribution, Top 4, and reviews', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/u/rafa');
    await expect(page.getByRole('heading', { name: 'Rafa' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Estatísticas' })).toBeVisible();
    await expect(page.getByRole('list', { name: /Distribuição de notas de Rafa/i })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Top 4' })).toBeVisible();
    const top4List = page.getByRole('list', { name: 'Top 4 discos' });
    await expect(top4List).toBeVisible();
    await expect(top4List.getByRole('listitem')).toHaveCount(4);

    await expect(page.getByRole('heading', { name: 'Avaliações' })).toBeVisible();
    // The 8 most recent reviews are visible; older ones sit inside the "Ver mais" collapse.
    const reviewsList = page.getByRole('list', { name: 'Avaliações de Rafa' });
    await expect(reviewsList).toBeVisible();
    await expect(reviewsList.getByRole('listitem')).toHaveCount(8);

    const moreReviewsList = page.getByRole('list', { name: 'Mais avaliações de Rafa' });
    await expect(moreReviewsList).toBeHidden();
    await page.locator('summary', { hasText: /Ver mais \d+ avaliaç/ }).click();
    await expect(moreReviewsList).toBeVisible();
    await expect(
      page
        .getByRole('list', { name: /Avaliações de Rafa/i })
        .getByRole('link', { name: /Clube Da Esquina/i }),
    ).toBeVisible();
  });

  test('Nina searches an album, publishes a review with tags and favorite track, sees it on profile, edits, and deletes it', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    let albumUrl: string | null = null;
    let reviewPublished = false;

    try {
      // Go to /buscar (defaults to Álbuns tab)
      await page.goto('/buscar');
      await expect(page.getByRole('link', { name: 'Álbuns' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const searchInput = page.getByRole('searchbox', { name: /buscar por álbum ou artista/i });
      await searchInput.fill('Discovery Daft Punk');
      await page.getByRole('button', { name: 'Buscar' }).click();

      await expect(page).toHaveURL(/\/buscar\?q=Discovery/);
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await expect(resultsList).toBeVisible();

      // Open Discovery by Daft Punk (already seeded in catalog to minimize flakiness)
      const discoveryRow = resultsList.getByRole('link', { name: /Discovery.*Daft Punk/i }).first();
      await expect(discoveryRow).toBeVisible();
      await discoveryRow.click();

      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      albumUrl = page.url();
      await expect(page.getByRole('heading', { name: /Discovery/i })).toBeVisible();

      // If a previous failed run left Nina's review on Discovery, remove it first for a clean start.
      const existingDeleteBtn = page.getByRole('button', { name: 'Excluir', exact: true });
      if (await existingDeleteBtn.isVisible()) {
        await existingDeleteBtn.click();
        await page.getByRole('button', { name: 'Excluir avaliação', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Publicar nota' })).toBeVisible();
      }

      // Check Nina's current review count before publishing
      await page.goto('/u/nina');
      const statsSection = page.locator('section', {
        has: page.getByRole('heading', { name: 'Estatísticas' }),
      });
      const initialCountText =
        (await statsSection.locator('p.display-condensed').first().textContent()) ?? '0';
      const initialReviewCount = Number.parseInt(initialCountText.trim(), 10);

      // Return to Discovery: verify empty initial state (F4), large 0-10 control + ±0.5 (F5),
      // compact "Ouvir em…" menu (F16), and no duplicate favorite-track select (F17).
      await page.goto(albumUrl);
      const reviewRegion = page.getByRole('region', { name: 'Sua avaliação' });
      const publishBtn = reviewRegion.getByRole('button', { name: 'Publicar nota' });
      await expect(publishBtn).toBeDisabled();
      await expect(reviewRegion.getByTestId('composer-score-status')).toHaveText(
        'Escolha uma nota de 0 a 10',
      );
      await expect(
        reviewRegion.getByRole('button', { name: 'Aumentar nota em 0.5' }),
      ).toBeDisabled();
      await expect(reviewRegion.locator('#review-favorite-track')).toHaveCount(0);

      // Verify "Ouvir em…" disclosure toggles streaming links cleanly
      const listenBtn = page.getByRole('button', { name: 'Ouvir em…' });
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'false');
      await listenBtn.click();
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('link', { name: 'Deezer' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Spotify' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'YouTube Music' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'false');

      // Pick 8, then +0.5 => 8.5, unlocking "Publicar nota"
      const scoreGroup = reviewRegion.getByRole('radiogroup', { name: 'Nota de 0 a 10' });
      await scoreGroup.getByRole('radio', { name: 'Nota 8', exact: true }).click();
      await expect(publishBtn).toBeEnabled();
      await reviewRegion.getByRole('button', { name: 'Aumentar nota em 0.5' }).click();
      await expect(reviewRegion.getByTestId('composer-score-status')).toHaveText('Nota 8.5 de 10');

      // Toggle two quick tags
      await page.getByRole('button', { name: 'Viciante', exact: true }).click();
      await page.getByRole('button', { name: 'Produção impecável', exact: true }).click();

      // Fill review comment
      const initialBody = `Som impecável do começo ao fim (e2e ${Date.now()}).`;
      await page.getByLabel('Comentário').fill(initialBody);

      // Publish
      await publishBtn.click();
      reviewPublished = true;

      await expect(reviewRegion.getByRole('status')).toContainText('Nota publicada');
      await expect(page.getByText(initialBody)).toBeVisible();
      await expect(
        page.getByRole('list', { name: 'Suas tags' }).getByText('Viciante'),
      ).toBeVisible();
      await expect(
        page.getByRole('list', { name: 'Suas tags' }).getByText('Produção impecável'),
      ).toBeVisible();

      // Verify on Nina's profile: review count incremented and Discovery appears in her reviews
      await page.goto('/u/nina');
      const updatedCountText =
        (await statsSection.locator('p.display-condensed').first().textContent()) ?? '0';
      expect(Number.parseInt(updatedCountText.trim(), 10)).toBe(initialReviewCount + 1);
      await expect(
        page
          .getByRole('list', { name: /Avaliações de Nina/i })
          .getByRole('link', { name: /Discovery/i }),
      ).toBeVisible();

      // Return to Discovery, edit review (starts at saved 8.5) to 9.0 with updated comment
      await page.goto(albumUrl);
      await page.getByRole('button', { name: 'Editar avaliação' }).click();
      await expect(reviewRegion.getByTestId('composer-score-status')).toHaveText('Nota 8.5 de 10');
      await expect(reviewRegion.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
      await reviewRegion.getByRole('button', { name: 'Aumentar nota em 0.5' }).click();
      await expect(reviewRegion.getByTestId('composer-score-status')).toHaveText('Nota 9.0 de 10');
      const editedBody = `Ainda melhor na segunda ouvida (e2e ${Date.now()}).`;
      await page.getByLabel('Comentário').fill(editedBody);
      await page.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(reviewRegion.getByRole('status')).toContainText('Avaliação atualizada');
      await expect(page.getByText(editedBody)).toBeVisible();

      // Delete review via confirmation Sheet -> returns to empty state with Publish disabled
      await page.getByRole('button', { name: 'Excluir', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Excluir avaliação?' })).toBeVisible();
      await page.getByRole('button', { name: 'Excluir avaliação', exact: true }).click();
      reviewPublished = false;

      await expect(reviewRegion.getByRole('status')).toContainText('Avaliação excluída');
      await expect(reviewRegion.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();
    } finally {
      if (reviewPublished && albumUrl) {
        try {
          await page.goto(albumUrl);
          const deleteBtn = page.getByRole('button', { name: 'Excluir', exact: true });
          if (await deleteBtn.isVisible({ timeout: 3000 })) {
            await deleteBtn.click();
            await page.getByRole('button', { name: 'Excluir avaliação', exact: true }).click();
            await expect(page.getByRole('button', { name: 'Publicar nota' })).toBeVisible({
              timeout: 5000,
            });
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });
});
